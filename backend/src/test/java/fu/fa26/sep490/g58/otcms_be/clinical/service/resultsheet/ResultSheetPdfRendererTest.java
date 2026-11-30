package fu.fa26.sep490.g58.otcms_be.clinical.service.resultsheet;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;

class ResultSheetPdfRendererTest {
    @Test
    void handlesControlCharactersAndUnsupportedGlyphsInFreeText() throws Exception {
        byte[] bytes = new ResultSheetPdfRenderer().render(new ResultSheetPdfRenderer.Snapshot(
                "Nguyễn Thị Ánh", List.of("Lời dặn: Nghỉ ngơi" + (char) 1 + " và tái khám \uD83D\uDE00")));
        try (var document = Loader.loadPDF(bytes)) {
            String text = new PDFTextStripper().getText(document);
            assertTrue(text.contains("Nguyễn Thị Ánh"), text);
            assertTrue(text.contains("Nghỉ ngơi và tái khám ?"), text);
        }
    }

    @Test
    void rendersVietnameseAndPatientNameAcrossPages() throws Exception {
        List<String> lines = new ArrayList<>();
        lines.add("Lý do khám: Đau khớp gối bên phải");
        lines.add("Mô tả chấn thương: Sưng gối");
        lines.add("Hướng điều trị: Chăm sóc tại nhà");
        lines.add("Xét nghiệm: —");
        for (int i = 0; i < 80; i++) lines.add("Lời dặn: Tái khám theo chỉ định của bác sĩ.");
        lines.add("Bác sĩ: Trần Thị Hương");

        byte[] bytes = new ResultSheetPdfRenderer().render(
                new ResultSheetPdfRenderer.Snapshot("Nguyễn Thị Ánh", lines));
        try (var document = Loader.loadPDF(bytes)) {
            String text = new PDFTextStripper().getText(document);
            assertTrue(document.getNumberOfPages() > 1);
            assertTrue(text.contains("PHIẾU KHÁM BỆNH"), text);
            assertTrue(text.contains("Nguyễn Thị Ánh"), text);
            assertTrue(text.contains("Đau khớp gối bên phải"), text);
            assertTrue(text.contains("Xét nghiệm"), text);
            assertTrue(text.contains("Mô tả chấn thương"), text);
            assertTrue(text.contains("Sưng gối"), text);
            assertTrue(text.contains("Hướng điều trị"), text);
            assertTrue(text.contains("Chăm sóc tại nhà"), text);
            assertTrue(text.contains("Trần Thị Hương"), text);
        }
    }

    @Test
    void rendersLaboratoryTableWithEvaluationAndImagingSubHeading() throws Exception {
        List<String> lines = List.of(
                "II. CẬN LÂM SÀNG",
                "A. Xét nghiệm",
                "LAB|1|Hồng cầu (RBC)|4,8|T/L|4,2 – 5,8|Trong khoảng|0",
                "LAB|2|Bạch cầu (WBC)|12,0|G/L|4,0 – 10,0|Cao|1",
                "B. Chẩn đoán hình ảnh",
                "MRI (Khớp gối trái): bình thường",
                "Bác sĩ: Trần Thị Hương");

        byte[] bytes = new ResultSheetPdfRenderer().render(new ResultSheetPdfRenderer.Snapshot("Nguyễn Thị Ánh", lines));
        try (var document = Loader.loadPDF(bytes)) {
            String text = new PDFTextStripper().getText(document);
            assertTrue(text.contains("Chỉ số xét nghiệm"), text);
            assertTrue(text.contains("Tham chiếu"), text);
            assertTrue(text.contains("Đánh giá"), text);
            assertTrue(text.contains("Hồng cầu (RBC)"), text);
            assertTrue(text.contains("Bạch cầu (WBC)"), text);
            assertTrue(text.contains("12,0"), text);
            assertTrue(text.contains("Cao"), text);
            assertTrue(text.contains("B. Chẩn đoán hình ảnh"), text);
            assertTrue(text.contains("bình thường"), text);
        }
    }
}
