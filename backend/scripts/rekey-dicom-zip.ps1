[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string] $InputZip,

    [string] $OutputZip,

    [string] $RequestId,

    # Batch mode: one ZIP per imaging request currently assigned to the signed-in technician.
    [switch] $AllAssigned,

    # Batch output folder; defaults to the folder of InputZip.
    [string] $OutputDirectory,

    # Only regenerate Study/Series/SOP UIDs; patient and accession tags are left as in InputZip.
    # Needs no sign-in or RequestId. Use only when the backend runs with OTCMS_IMAGING_IDENTITY_SKIP_VERIFICATION=true.
    [switch] $UidOnly,

    [string] $BackendBaseUrl = $env:OTCMS_API_BASE_URL,

    [string] $AccessToken,

    # Manual identity fields are retained for offline archive preparation only.
    [ValidateLength(1, 64)]
    [string] $PatientId,

    [ValidateLength(1, 64)]
    [string] $PatientIssuer,

    [ValidateLength(1, 16)]
    [string] $AccessionNumber,

    [ValidateLength(1, 64)]
    [string] $AccessionIssuerLocalNamespace,

    [string] $PatientName = '',

    [string] $PatientBirthDate = '',

    [ValidateSet('', 'M', 'F', 'O')]
    [string] $PatientSex = ''
)

# Rewrites a demo DICOM ZIP using the identity assigned to an authorized imaging order.
# RequestId accepts a full UUID or an unambiguous CD-XXXXXXXX display code from assigned work.
# For online generation, the API base URL is read from frontend/.env.local when not set in the environment.
# -AllAssigned writes <InputZip name>-CD-XXXXXXXX.zip into OutputDirectory for every assigned request,
# so no RequestId or CD code has to be typed per order. Existing outputs are skipped, never overwritten.
# If no explicit access token is supplied, the script signs in to the target backend using
# a runtime credential prompt and immediately uses the fresh session token.
# Every ZIP carries the identity of one request and fresh Study/Series/SOP UIDs, so upload each ZIP once.

$ErrorActionPreference = 'Stop'

$backendDirectory = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$repositoryDirectory = [System.IO.Path]::GetFullPath((Join-Path $backendDirectory '..'))
$mavenWrapper = Join-Path $backendDirectory 'mvnw.cmd'
$javaSource = Join-Path $PSScriptRoot 'RekeyDicomZip.java'
$resolvedInput = (Resolve-Path -LiteralPath $InputZip).Path

$hasRequestId = -not [string]::IsNullOrWhiteSpace($RequestId)
$batchMode = $AllAssigned.IsPresent
if ($batchMode -and $hasRequestId) {
    throw 'Use either -RequestId (one ZIP) or -AllAssigned (one ZIP per assigned request), not both.'
}
if ($UidOnly -and ($batchMode -or $hasRequestId -or $PatientId -or $PatientIssuer -or $AccessionNumber -or $AccessionIssuerLocalNamespace)) {
    throw '-UidOnly cannot be combined with -RequestId, -AllAssigned or identity fields.'
}
if (-not $batchMode -and [string]::IsNullOrWhiteSpace($OutputZip)) {
    throw 'OutputZip is required unless -AllAssigned is used.'
}

# Windows PowerShell drops empty-string arguments to native commands; a single space stands for "blank".
function Get-NativeArg([string] $value) {
    if ([string]::IsNullOrWhiteSpace($value)) { ' ' } else { $value.Trim() }
}

function Get-ShortCode([string] $id) {
    'CD-' + $id.Replace('-', '').Substring(0, 8).ToUpperInvariant()
}

# Each job pairs a request (or $null for manual identity) with the output path of its ZIP.
$jobs = [System.Collections.Generic.List[object]]::new()
$baseUrl = $null
$headers = $null

if ($UidOnly) {
    $jobs.Add([pscustomobject]@{ RequestId = $null; Output = [System.IO.Path]::GetFullPath($OutputZip) })
} elseif ($hasRequestId -or $batchMode) {
    if ([string]::IsNullOrWhiteSpace($BackendBaseUrl)) {
        $frontendEnvPath = Join-Path $repositoryDirectory 'frontend/.env.local'
        if (Test-Path -LiteralPath $frontendEnvPath -PathType Leaf) {
            $apiBaseUrlLine = Get-Content -LiteralPath $frontendEnvPath |
                Where-Object { $_ -match '^\s*NEXT_PUBLIC_API_BASE_URL\s*=' } |
                Select-Object -First 1

            if ($apiBaseUrlLine -match '^\s*NEXT_PUBLIC_API_BASE_URL\s*=\s*(.*?)\s*$') {
                $BackendBaseUrl = $Matches[1].Trim()
                if ($BackendBaseUrl.Length -ge 2) {
                    $firstCharacter = $BackendBaseUrl[0]
                    $lastCharacter = $BackendBaseUrl[$BackendBaseUrl.Length - 1]
                    if (($firstCharacter -eq '"' -and $lastCharacter -eq '"') -or
                        ($firstCharacter -eq "'" -and $lastCharacter -eq "'")) {
                        $BackendBaseUrl = $BackendBaseUrl.Substring(1, $BackendBaseUrl.Length - 2)
                    }
                }
            }
        }

        if ([string]::IsNullOrWhiteSpace($BackendBaseUrl)) {
            $BackendBaseUrl = 'http://localhost:8080'
        }
    }
    if ([string]::IsNullOrWhiteSpace($AccessToken)) {
        $credential = Get-Credential -Message 'Sign in as the imaging technician used on the OTCMS tunnel.'
        if (-not $credential) {
            throw 'Imaging-technician sign-in was cancelled.'
        }

        $plainPassword = $null
        try {
            $plainPassword = $credential.GetNetworkCredential().Password
            $loginBody = @{
                username   = $credential.UserName
                password   = $plainPassword
                rememberMe = $false
            } | ConvertTo-Json -Compress
            $login = Invoke-RestMethod -Method Post `
                -Uri "$($BackendBaseUrl.TrimEnd('/'))/api/auth/staff/login" `
                -ContentType 'application/json' `
                -Body $loginBody
            $AccessToken = [string] $login.accessToken
        } finally {
            $plainPassword = $null
            $loginBody = $null
            $credential = $null
        }
    }
    if ([string]::IsNullOrWhiteSpace($AccessToken)) {
        throw 'The OTCMS staff login did not return an access token.'
    }

    # An explicitly supplied token may include quotes or wrapped lines.
    $tokenText = [System.Text.RegularExpressions.Regex]::Replace($AccessToken, '\s+', '')
    $tokenMatch = [System.Text.RegularExpressions.Regex]::Match(
        $tokenText,
        '[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+'
    )
    if (-not $tokenMatch.Success) {
        throw 'AccessToken must contain a JWT. Copy the accessToken value from the latest login response.'
    }
    $AccessToken = $tokenMatch.Value

    $baseUrl = $BackendBaseUrl.TrimEnd('/')
    $headers = @{ Authorization = "Bearer $AccessToken" }

    # Every request assigned to this technician, across all pages. The list also contains requests whose
    # result is already available; the DICOM identity endpoint only serves PENDING and IN_PROGRESS ones.
    $assignedIds = [System.Collections.Generic.List[string]]::new()
    $uploadableIds = [System.Collections.Generic.List[string]]::new()
    $page = 0
    $pageCount = 1
    while ($page -lt $pageCount) {
        $workPage = Invoke-RestMethod -Method Get -Headers $headers `
            -Uri "$baseUrl/api/v1/imaging-requests/assigned-upload-work?page=$page&size=100"
        foreach ($item in $workPage.items) {
            $assignedIds.Add([string] $item.requestId)
            if ([string] $item.status -in @('PENDING', 'IN_PROGRESS')) { $uploadableIds.Add([string] $item.requestId) }
        }
        $page++
        $pageCount = [Math]::Max(1, [Math]::Ceiling([double] $workPage.totalElements / [Math]::Max(1, [int] $workPage.size)))
    }

    if ($batchMode) {
        if ($uploadableIds.Count -eq 0) {
            throw 'No imaging request awaiting upload (PENDING or IN_PROGRESS) is assigned to this technician.'
        }
        $notUploadable = $assignedIds.Count - $uploadableIds.Count
        if ($notUploadable -gt 0) {
            Write-Host "Ignoring $notUploadable assigned request(s) that already have a result or are not awaiting upload."
        }
        $outputRoot = if ([string]::IsNullOrWhiteSpace($OutputDirectory)) {
            Split-Path -Parent $resolvedInput
        } else {
            [System.IO.Path]::GetFullPath($OutputDirectory)
        }
        $inputBaseName = [System.IO.Path]::GetFileNameWithoutExtension($resolvedInput)
        foreach ($id in $uploadableIds) {
            $jobs.Add([pscustomobject]@{
                RequestId = $id
                Output    = Join-Path $outputRoot ("$inputBaseName-$(Get-ShortCode $id).zip")
            })
        }
    } else {
        $shortCode = [System.Text.RegularExpressions.Regex]::Match(
            $RequestId.Trim(),
            '^(?i:CD)-(?<prefix>[0-9A-F]{8})$'
        )
        if ($shortCode.Success) {
            $requestedCode = "CD-$($shortCode.Groups['prefix'].Value.ToUpperInvariant())"
            $candidates = @($assignedIds | Where-Object { (Get-ShortCode $_) -eq $requestedCode })
            if ($candidates.Count -eq 0) {
                throw "No assigned imaging request matches $RequestId. Use the code from the assigned-upload-work list or the full UUID."
            }
            if ($candidates.Count -gt 1) {
                throw "The short request code $RequestId is ambiguous for this technician. Use the full request UUID."
            }
            $RequestId = $candidates[0]
        }
        $jobs.Add([pscustomobject]@{ RequestId = $RequestId; Output = [System.IO.Path]::GetFullPath($OutputZip) })
    }
} elseif (
    [string]::IsNullOrWhiteSpace($PatientId) -or
    [string]::IsNullOrWhiteSpace($PatientIssuer) -or
    [string]::IsNullOrWhiteSpace($AccessionNumber) -or
    [string]::IsNullOrWhiteSpace($AccessionIssuerLocalNamespace)
) {
    throw 'Supply RequestId (or -AllAssigned) for automatic identity lookup, or all four manual DICOM identity fields.'
} else {
    $jobs.Add([pscustomobject]@{ RequestId = $null; Output = [System.IO.Path]::GetFullPath($OutputZip) })
}

foreach ($job in $jobs) {
    if ([string]::Equals($resolvedInput, $job.Output, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'InputZip and OutputZip must be different files; the source archive is preserved.'
    }
    # A single explicit output must be new; in batch mode an existing file is kept and skipped.
    if (-not $batchMode -and (Test-Path -LiteralPath $job.Output)) {
        throw "Output already exists: $($job.Output)"
    }
}
if (-not (Test-Path -LiteralPath $mavenWrapper -PathType Leaf)) {
    throw "Maven wrapper was not found: $mavenWrapper"
}
if (-not (Test-Path -LiteralPath $javaSource -PathType Leaf)) {
    throw "DICOM re-key helper was not found: $javaSource"
}

$java = Get-Command 'java' -ErrorAction SilentlyContinue
$javac = Get-Command 'javac' -ErrorAction SilentlyContinue
if (-not $java -or -not $javac) {
    throw 'Java 21 (java and javac) must be available on PATH.'
}

$tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
$workDirectory = Join-Path $tempRoot ("otcms-dicom-rekey-" + [guid]::NewGuid().ToString('N'))
[System.IO.Directory]::CreateDirectory($workDirectory) | Out-Null
$classpathFile = Join-Path $workDirectory 'runtime-classpath.txt'

try {
    Push-Location $backendDirectory
    try {
        & $mavenWrapper -q `
            '-Dmdep.includeScope=runtime' `
            "-Dmdep.outputFile=$classpathFile" `
            'org.apache.maven.plugins:maven-dependency-plugin:3.8.1:build-classpath'
        if ($LASTEXITCODE -ne 0) {
            throw 'Maven could not resolve the backend runtime classpath.'
        }
    } finally {
        Pop-Location
    }

    $runtimeClasspath = (Get-Content -LiteralPath $classpathFile -Raw).Trim()
    if ([string]::IsNullOrWhiteSpace($runtimeClasspath)) {
        throw 'Maven returned an empty backend runtime classpath.'
    }

    & $javac.Source -proc:none -encoding UTF-8 -cp $runtimeClasspath -d $workDirectory $javaSource
    if ($LASTEXITCODE -ne 0) {
        throw 'Could not compile the DICOM re-key helper.'
    }

    $helperClasspath = "$workDirectory;$runtimeClasspath"
    $optionalPatientName = if ([string]::IsNullOrWhiteSpace($PatientName)) { ' ' } else { $PatientName.Trim() }
    $optionalBirthDate = if ([string]::IsNullOrWhiteSpace($PatientBirthDate)) { ' ' } else { $PatientBirthDate.Trim() }
    $optionalSex = if ([string]::IsNullOrWhiteSpace($PatientSex)) { ' ' } else { $PatientSex.Trim() }

    $created = 0
    $skipped = 0
    $failed = [System.Collections.Generic.List[string]]::new()
    foreach ($job in $jobs) {
        $label = if ($job.RequestId) { Get-ShortCode $job.RequestId } elseif ($UidOnly) { 'uid-only' } else { 'manual identity' }
        if ($batchMode -and (Test-Path -LiteralPath $job.Output)) {
            Write-Host "[$label] skipped, output already exists: $($job.Output)"
            $skipped++
            continue
        }
        try {
            if ($job.RequestId) {
                $identity = Invoke-RestMethod -Method Get -Headers $headers `
                    -Uri "$baseUrl/api/v1/imaging/requests/$($job.RequestId)/dicom-identity"
                $PatientId = [string] $identity.patientId
                $PatientIssuer = [string] $identity.patientIssuer
                $AccessionNumber = [string] $identity.accessionNumber
                $AccessionIssuerLocalNamespace = [string] $identity.accessionIssuerLocalNamespace
            }
            & $java.Source -cp $helperClasspath 'RekeyDicomZip' `
                $resolvedInput `
                $job.Output `
                (Get-NativeArg $PatientId) `
                (Get-NativeArg $PatientIssuer) `
                (Get-NativeArg $AccessionNumber) `
                (Get-NativeArg $AccessionIssuerLocalNamespace) `
                $optionalPatientName `
                $optionalBirthDate `
                $optionalSex
            if ($LASTEXITCODE -ne 0) {
                throw 'DICOM ZIP re-keying failed; the input archive was not modified.'
            }
            if ($job.RequestId) {
                Write-Host "[$label] DICOM identity loaded from assigned imaging request $($job.RequestId)."
            }
            $created++
        } catch {
            if (-not $batchMode) { throw }
            Write-Warning "[$label] $($_.Exception.Message)"
            $failed.Add($label)
        }
    }

    if ($batchMode) {
        Write-Host "Batch finished: $created created, $skipped skipped, $($failed.Count) failed."
        Write-Host 'Each ZIP only matches the request in its file name; upload it to that request.'
        if ($failed.Count -gt 0) {
            throw "Failed requests: $($failed -join ', ')"
        }
    }
} finally {
    $resolvedTempRoot = [System.IO.Path]::GetFullPath($tempRoot).TrimEnd('\') + '\'
    $resolvedWorkDirectory = [System.IO.Path]::GetFullPath($workDirectory)
    if (-not $resolvedWorkDirectory.StartsWith($resolvedTempRoot, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Refusing to remove a temporary path outside the system temp directory.'
    }
    if (Test-Path -LiteralPath $resolvedWorkDirectory) {
        Remove-Item -LiteralPath $resolvedWorkDirectory -Recurse -Force
    }
}
