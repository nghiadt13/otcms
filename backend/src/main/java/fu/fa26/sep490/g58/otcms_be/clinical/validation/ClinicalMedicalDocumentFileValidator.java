package fu.fa26.sep490.g58.otcms_be.clinical.validation;

import fu.fa26.sep490.g58.otcms_be.clinical.exception.ClinicalOperationException;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ClinicalMedicalDocumentType;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalMedicalDocumentService.DocumentFile;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.imageio.ImageIO;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.interactive.action.PDAction;
import org.apache.pdfbox.pdmodel.interactive.action.PDActionImportData;
import org.apache.pdfbox.pdmodel.interactive.action.PDActionJavaScript;
import org.apache.pdfbox.pdmodel.interactive.action.PDActionLaunch;
import org.apache.pdfbox.pdmodel.interactive.annotation.PDAnnotation;
import org.apache.pdfbox.pdmodel.interactive.annotation.PDAnnotationFileAttachment;
import org.apache.pdfbox.pdmodel.interactive.annotation.PDAnnotationWidget;
import org.apache.pdfbox.pdmodel.interactive.form.PDAcroForm;
import org.apache.pdfbox.pdmodel.interactive.form.PDField;
import org.springframework.stereotype.Component;

@Component
public class ClinicalMedicalDocumentFileValidator {
    /** Matches the existing application.yml multipart 2MB limit. */
    public static final int MAX_BYTES = 2 * 1024 * 1024;

    public DocumentFile validate(ClinicalMedicalDocumentType type, DocumentFile file) {
        if (type == null || file == null) throw unsuitable();
        byte[] bytes = file.bytes();
        if (bytes == null || bytes.length == 0 || bytes.length > MAX_BYTES || file.mediaType() == null) throw unsuitable();
        String media = file.mediaType().split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
        if (type == ClinicalMedicalDocumentType.CLINIC_EXAMINATION_REPORT && !media.equals("application/pdf")) throw unsuitable();
        String filename = file.originalFilename();
        if (filename == null) throw unsuitable();
        filename = filename.replace('\\', '/'); filename = filename.substring(filename.lastIndexOf('/') + 1)
                .replaceAll("[\\p{Cntrl}]", "").trim();
        if (filename.isBlank() || filename.equals(".") || filename.equals("..") || filename.length() > 255) throw unsuitable();
        if (!matchesExtension(filename, media)) throw unsuitable();
        boolean valid = switch (media) {
            case "application/pdf" -> pdf(bytes);
            case "image/jpeg" -> bytes.length >= 8 && (bytes[0] & 255) == 255 && (bytes[1] & 255) == 216
                    && (bytes[2] & 255) == 255 && (bytes[bytes.length - 2] & 255) == 255 && (bytes[bytes.length - 1] & 255) == 217
                    && decodableImage(bytes);
            case "image/png" -> bytes.length >= 20
                    && Arrays.equals(Arrays.copyOf(bytes, 8), new byte[]{(byte) 137, 80, 78, 71, 13, 10, 26, 10})
                    && Arrays.equals(Arrays.copyOfRange(bytes, bytes.length - 8, bytes.length - 4), new byte[]{73, 69, 78, 68})
                    && decodableImage(bytes);
            default -> false;
        };
        if (!valid) throw unsuitable();
        return new DocumentFile(filename, media, bytes);
    }
    private static boolean matchesExtension(String filename, String media) {
        int dot = filename.lastIndexOf('.');
        if (dot < 0 || dot == filename.length() - 1) return false;
        String ext = filename.substring(dot + 1).toLowerCase(Locale.ROOT);
        return switch (media) {
            case "application/pdf" -> ext.equals("pdf");
            case "image/jpeg" -> ext.equals("jpg") || ext.equals("jpeg");
            case "image/png" -> ext.equals("png");
            default -> false;
        };
    }
    private static boolean decodableImage(byte[] bytes) {
        try {
            BufferedImage image = ImageIO.read(new ByteArrayInputStream(bytes));
            return image != null && image.getWidth() > 0 && image.getHeight() > 0;
        } catch (IOException | RuntimeException exception) {
            return false;
        }
    }
    private boolean pdf(byte[] bytes) {
        if (bytes.length < 32) return false;
        String header = new String(bytes, 0, Math.min(8, bytes.length), StandardCharsets.US_ASCII);
        if (!header.matches("%PDF-[12]\\.[0-9]")) return false;
        String body = new String(bytes, StandardCharsets.ISO_8859_1);
        String tail = body.substring(Math.max(0, body.length() - 1024)).stripTrailing();
        if (!(body.contains(" obj") && body.contains("endobj") && body.contains("startxref") && tail.endsWith("%%EOF"))) {
            return false;
        }
        try (PDDocument document = Loader.loadPDF(bytes)) {
            return !document.isEncrypted() && document.getNumberOfPages() >= 1 && !containsActiveContent(document);
        } catch (IOException | RuntimeException exception) {
            return false;
        }
    }
    private static boolean containsActiveContent(PDDocument document) throws IOException {
        var catalog = document.getDocumentCatalog();
        var names = catalog.getNames();
        if (names != null && (names.getJavaScript() != null || names.getEmbeddedFiles() != null)) return true;
        if (catalog.getOpenAction() instanceof PDAction action && containsUnsafeAction(action)) return true;
        var catalogActions = catalog.getActions();
        if (catalogActions != null && containsUnsafeAction(catalogActions.getWC(), catalogActions.getWS(),
                catalogActions.getDS(), catalogActions.getWP(), catalogActions.getDP())) return true;
        PDAcroForm form = catalog.getAcroForm();
        if (form != null) {
            for (PDField field : form.getFieldTree()) {
                var actions = field.getActions();
                if (actions != null && containsUnsafeAction(actions.getK(), actions.getF(), actions.getV(), actions.getC())) return true;
                for (var widget : field.getWidgets()) {
                    var wa = widget.getActions();
                    if (wa != null && containsUnsafeAction(wa.getE(), wa.getX(), wa.getD(), wa.getU(), wa.getFo(),
                            wa.getBl(), wa.getPO(), wa.getPC(), wa.getPV(), wa.getPI())) return true;
                }
            }
        }
        for (PDPage page : document.getPages()) {
            var pa = page.getActions();
            if (pa != null && containsUnsafeAction(pa.getO(), pa.getC())) return true;
            for (PDAnnotation annotation : page.getAnnotations()) {
                if (annotation instanceof PDAnnotationFileAttachment) return true;
                if (annotation instanceof PDAnnotationWidget widget) {
                    if (containsUnsafeAction(widget.getAction())) return true;
                    var wa = widget.getActions();
                    if (wa != null && containsUnsafeAction(wa.getE(), wa.getX(), wa.getD(), wa.getU(), wa.getFo(),
                            wa.getBl(), wa.getPO(), wa.getPC(), wa.getPV(), wa.getPI())) return true;
                }
            }
        }
        return false;
    }
    private static boolean containsUnsafeAction(PDAction... actions) {
        if (actions == null) return false;
        for (PDAction action : actions) {
            if (action == null) continue;
            var next = action.getNext();
            if (action instanceof PDActionJavaScript || action instanceof PDActionLaunch
                    || action instanceof PDActionImportData
                    || (next != null && containsUnsafeAction(next.toArray(PDAction[]::new)))) return true;
        }
        return false;
    }
    private static ClinicalOperationException unsuitable() { return new ClinicalOperationException("MSG-47"); }
}
