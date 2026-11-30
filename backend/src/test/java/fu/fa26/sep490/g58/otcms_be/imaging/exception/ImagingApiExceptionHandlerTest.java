package fu.fa26.sep490.g58.otcms_be.imaging.exception;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

class ImagingApiExceptionHandlerTest {
    private static final String INGEST = "/api/v1/imaging/requests/a/attempts/b/ingest-operations";

    private final ImagingApiExceptionHandler handler = new ImagingApiExceptionHandler();

    @Test
    void fileReasonsKeepTheirOwnCodeForTheTechnicianMessage() {
        assertEquals("IMAGING_UPLOAD_TOO_LARGE", ingestCode("BODY_TOO_LARGE"));
        assertEquals("IMAGING_FILE_COUNT_LIMIT_EXCEEDED", ingestCode("FILE_COUNT_LIMIT_EXCEEDED"));
        assertEquals("IMAGING_EMPTY_DICOM_FILE", ingestCode("EMPTY_DICOM_FILE"));
        assertEquals("IMAGING_UNSUPPORTED_ZIP_ENTRY_TYPE", ingestCode("UNSUPPORTED_ZIP_ENTRY_TYPE"));
    }

    @Test
    void otherFileReasonsStayOnTheGenericMessage() {
        assertEquals("MSG-47", ingestCode("DICOM_PARSE_ERROR"));
        assertEquals("MSG-47", ingestCode("FILE_COUNT_INVALID"));
        assertEquals("MSG-47", ingestCode(null));
        assertEquals("MSG-47", handler.operation(new ImagingOperationException(ImagingOperationOutcome.FILE_INVALID),
                new MockHttpServletRequest("POST", INGEST)).getBody().error().code());
    }

    @Test
    void fileReasonsStillReturnUnprocessableEntity() {
        var response = handler.operation(
                new ImagingOperationException(ImagingOperationOutcome.FILE_INVALID, new IllegalStateException("BODY_TOO_LARGE")),
                new MockHttpServletRequest("POST", INGEST));
        assertEquals(422, response.getStatusCode().value());
    }

    private String ingestCode(String reason) {
        return handler.operation(
                new ImagingOperationException(ImagingOperationOutcome.FILE_INVALID, new IllegalStateException(reason)),
                new MockHttpServletRequest("POST", INGEST)).getBody().error().code();
    }
}
