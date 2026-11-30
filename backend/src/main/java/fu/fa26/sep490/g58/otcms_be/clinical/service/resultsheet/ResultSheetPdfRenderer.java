package fu.fa26.sep490.g58.otcms_be.clinical.service.resultsheet;

import fu.fa26.sep490.g58.otcms_be.common.pdf.PdfFonts;
import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.List;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDFont;
import org.springframework.stereotype.Component;

/** Renders an immutable clinical result snapshot as a printable, branded A4 sheet. */
@Component
public class ResultSheetPdfRenderer {
    private static final float MARGIN = 42;
    private static final float PAGE_WIDTH = PDRectangle.A4.getWidth();
    private static final float CONTENT_WIDTH = PAGE_WIDTH - 2 * MARGIN;
    private static final float FOOTER_LIMIT = 44;
    private static final float BODY_SIZE = 9.5f;
    private static final float LEADING = 13;
    private static final Color TEAL = new Color(13, 119, 109);
    private static final Color PALE_TEAL = new Color(226, 241, 238);
    private static final Color RULE = new Color(170, 190, 188);
    private static final Color INK = new Color(27, 43, 42);
    private static final Color MUTED = new Color(84, 103, 101);

    public record Snapshot(String patientName, List<String> lines) { }

    public byte[] render(Snapshot snapshot) {
        try (PDDocument document = new PDDocument(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            var fonts = PdfFonts.load(document);
            Layout layout = new Layout(document, fonts.regular(), fonts.bold());
            List<String> body = new ArrayList<>(snapshot.lines());
            String patientCode = takeValue(body, "Mã bệnh nhân:");
            String visitDate = takeValue(body, "Ngày khám:");
            String age = takeValue(body, "Tuổi:");
            String gender = takeValue(body, "Giới tính:");
            String doctor = takeValue(body, "Bác sĩ:");
            String issuedAt = takeValue(body, "Giờ phát hành:");
            String version = takeValue(body, "Phiên bản:");

            layout.startPage(true);
            layout.drawFirstPageHeader(snapshot.patientName(), patientCode, visitDate, age, gender);
            layout.drawBody(body);
            layout.drawDoctorBlock(doctor, issuedAt);
            layout.finish();
            layout.drawFooters(version);
            document.save(output);
            return output.toByteArray();
        } catch (IOException failure) {
            throw new UncheckedIOException("Unable to render result sheet", failure);
        }
    }

    private static String takeValue(List<String> lines, String label) {
        for (int index = 0; index < lines.size(); index++) {
            String line = lines.get(index);
            if (line.startsWith(label)) {
                lines.remove(index);
                return line.substring(label.length()).trim();
            }
        }
        return "—";
    }

    private static boolean isSection(String line) {
        return line.matches("^[IVX]+\\.\\s+.*");
    }

    /** Sub-heading inside a section, for example "A. Xét nghiệm". */
    private static boolean isSubSection(String line) {
        return line.matches("^[A-Z]\\.\\s+.*");
    }

    private static boolean isLabRow(String line) {
        return line.startsWith("LAB|");
    }

    /** Keep line breaks and replace glyphs unsupported by the embedded font. */
    private static String supportedText(PDFont font, String value) throws IOException {
        StringBuilder result = new StringBuilder();
        for (int offset = 0; offset < value.length();) {
            int codePoint = value.codePointAt(offset);
            offset += Character.charCount(codePoint);
            if (codePoint == '\n') {
                result.append('\n');
            } else if (Character.isISOControl(codePoint)) {
                result.append(' ');
            } else {
                String character = new String(Character.toChars(codePoint));
                try {
                    font.encode(character);
                    result.append(character);
                } catch (IllegalArgumentException unsupported) {
                    result.append('?');
                }
            }
        }
        return result.toString();
    }

    private static List<String> wrap(PDFont font, float size, String value, float maxWidth) throws IOException {
        List<String> result = new ArrayList<>();
        for (String paragraph : supportedText(font, value).split("\\n", -1)) {
            StringBuilder line = new StringBuilder();
            for (String word : paragraph.trim().split("\\s+")) {
                String candidate = line.isEmpty() ? word : line + " " + word;
                if (width(font, size, candidate) <= maxWidth) {
                    line.setLength(0);
                    line.append(candidate);
                    continue;
                }
                if (!line.isEmpty()) {
                    result.add(line.toString());
                    line.setLength(0);
                }
                for (int offset = 0; offset < word.length();) {
                    int codePoint = word.codePointAt(offset);
                    String character = new String(Character.toChars(codePoint));
                    if (!line.isEmpty() && width(font, size, line + character) > maxWidth) {
                        result.add(line.toString());
                        line.setLength(0);
                    }
                    line.append(character);
                    offset += Character.charCount(codePoint);
                }
            }
            result.add(line.toString());
        }
        return result;
    }

    private static float width(PDFont font, float size, String value) throws IOException {
        return font.getStringWidth(value) * size / 1000;
    }

    private static final class Layout {
        private final PDDocument document;
        private final PDFont regular;
        private final PDFont bold;
        private final List<PDPage> pages = new ArrayList<>();
        private PDPageContentStream content;
        private float y;

        private Layout(PDDocument document, PDFont regular, PDFont bold) {
            this.document = document;
            this.regular = regular;
            this.bold = bold;
        }

        private void startPage(boolean first) throws IOException {
            if (content != null) content.close();
            PDPage page = new PDPage(PDRectangle.A4);
            document.addPage(page);
            pages.add(page);
            content = new PDPageContentStream(document, page);
            y = PDRectangle.A4.getHeight() - MARGIN;
            if (first) {
                text(bold, 17, MARGIN, y, "OTCMS");
                text(regular, 9, MARGIN + 62, y + 1, "PHÒNG KHÁM CHẤN THƯƠNG CHỈNH HÌNH", MUTED);
                y -= 13;
                stroke(MARGIN, y, PAGE_WIDTH - MARGIN, y, TEAL, 1.5f);
                y -= 26;
                centered(bold, 17, y, "PHIẾU KHÁM BỆNH", INK);
                y -= 24;
            } else {
                text(bold, 10, MARGIN, y, "OTCMS  ·  PHIẾU KHÁM BỆNH", TEAL);
                y -= 20;
                stroke(MARGIN, y, PAGE_WIDTH - MARGIN, y, RULE, 0.6f);
                y -= 18;
            }
        }

        private void drawFirstPageHeader(String patientName, String patientCode, String visitDate,
                String age, String gender) throws IOException {
            float height = 57;
            ensure(height + 10);
            fill(MARGIN, y - height, CONTENT_WIDTH, height, PALE_TEAL);
            text(bold, 11, MARGIN + 12, y - 16, patientName, INK);
            text(regular, BODY_SIZE, MARGIN + 12, y - 33, "Mã bệnh nhân: " + patientCode, INK);
            text(regular, BODY_SIZE, MARGIN + 12, y - 47, "Ngày khám: " + visitDate, INK);
            float split = MARGIN + CONTENT_WIDTH * 0.64f;
            stroke(split, y - 8, split, y - height + 8, RULE, 0.6f);
            text(regular, BODY_SIZE, split + 14, y - 22, "Tuổi: " + age, INK);
            text(regular, BODY_SIZE, split + 14, y - 41, "Giới tính: " + gender, INK);
            y -= height + 12;
        }

        private void drawBody(List<String> lines) throws IOException {
            boolean inLabTable = false;
            for (int index = 0; index < lines.size();) {
                String line = lines.get(index++);
                if (line.isBlank()) continue;
                if (isLabRow(line)) {
                    if (!inLabTable) drawLabHeader();
                    inLabTable = true;
                    drawLabRow(line);
                    continue;
                }
                inLabTable = false;
                if (line.startsWith("LABNAME|")) {
                    drawLabCaption(line.substring("LABNAME|".length()));
                } else if (isSubSection(line)) {
                    drawSubSection(line);
                } else if (isSection(line)) {
                    drawSection(line);
                    if (line.startsWith("III.")) {
                        drawPrescriptionHeader();
                        while (index < lines.size() && !isSection(lines.get(index))) {
                            String item = lines.get(index++);
                            if (!item.isBlank()) drawPrescriptionRow(item);
                        }
                    }
                } else {
                    drawDetail(line);
                }
            }
        }

        private void drawSection(String title) throws IOException {
            ensure(25);
            fill(MARGIN, y - 20, CONTENT_WIDTH, 20, TEAL);
            text(bold, 10.5f, MARGIN + 10, y - 14, title, Color.WHITE);
            y -= 28;
        }

        private void drawSubSection(String title) throws IOException {
            ensure(24);
            y -= 4;
            text(bold, 10, MARGIN + 2, y - 10, title, TEAL);
            y -= 18;
        }

        private void drawLabCaption(String name) throws IOException {
            ensure(22);
            text(bold, BODY_SIZE, MARGIN + 2, y - 11, name, INK);
            y -= 18;
        }

        private static final float[] LAB_WIDTHS = { 0.07f, 0.27f, 0.14f, 0.10f, 0.20f, 0.22f };

        private void drawLabHeader() throws IOException {
            drawTableRow(LAB_WIDTHS, new String[] { "STT", "Chỉ số xét nghiệm", "Kết quả", "Đơn vị",
                    "Tham chiếu", "Đánh giá" }, true);
        }

        /** LAB|stt|indicator|result|unit|reference|evaluation|abnormal; abnormal rows print result and evaluation in bold. */
        private void drawLabRow(String line) throws IOException {
            String[] parts = line.split("\\|", -1);
            String[] cells = { cell(parts, 1), cell(parts, 2), cell(parts, 3), cell(parts, 4), cell(parts, 5), cell(parts, 6) };
            boolean abnormal = parts.length > 7 && "1".equals(parts[7].trim());
            drawTableRow(LAB_WIDTHS, cells, false, abnormal ? java.util.Set.of(2, 5) : java.util.Set.of());
        }

        private void drawDetail(String line) throws IOException {
            int separator = line.indexOf(':');
            if (separator < 0) {
                drawParagraph(line);
                return;
            }
            String label = line.substring(0, separator).trim();
            String value = line.substring(separator + 1).trim();
            float labelWidth = 132;
            List<String> labels = wrap(bold, BODY_SIZE, label, labelWidth - 14);
            List<String> values = wrap(regular, BODY_SIZE, value, CONTENT_WIDTH - labelWidth - 18);
            int rowLines = Math.max(labels.size(), values.size());
            float height = Math.max(22, rowLines * LEADING + 8);
            ensure(height);
            fill(MARGIN, y - height, labelWidth, height, PALE_TEAL);
            stroke(MARGIN, y - height, PAGE_WIDTH - MARGIN, y - height, RULE, 0.45f);
            for (int row = 0; row < labels.size(); row++) {
                text(bold, BODY_SIZE, MARGIN + 8, y - 14 - row * LEADING, labels.get(row), INK);
            }
            for (int row = 0; row < values.size(); row++) {
                text(regular, BODY_SIZE, MARGIN + labelWidth + 9, y - 14 - row * LEADING, values.get(row), INK);
            }
            y -= height;
        }

        private void drawParagraph(String value) throws IOException {
            List<String> wrapped = wrap(regular, BODY_SIZE, value, CONTENT_WIDTH - 16);
            float height = wrapped.size() * LEADING + 8;
            ensure(height);
            for (int row = 0; row < wrapped.size(); row++) {
                text(regular, BODY_SIZE, MARGIN + 8, y - 13 - row * LEADING, wrapped.get(row), INK);
            }
            y -= height;
        }

        private void drawPrescriptionHeader() throws IOException {
            ensure(22);
            float[] widths = { 0.08f, 0.27f, 0.21f, 0.21f, 0.23f };
            String[] labels = { "STT", "Tên thuốc", "Liều dùng", "Tần suất", "Cách dùng" };
            drawTableRow(widths, labels, true);
        }

        private void drawPrescriptionRow(String line) throws IOException {
            String[] parts = line.split("\\s*\\|\\s*", -1);
            String first = parts.length == 0 ? line : parts[0].trim();
            int dot = first.indexOf('.');
            String number = dot > 0 ? first.substring(0, dot).trim() : "";
            String medicine = dot > 0 ? first.substring(dot + 1).trim() : first;
            String[] cells = { number, medicine, cell(parts, 1), cell(parts, 2), cell(parts, 3) };
            float[] widths = { 0.08f, 0.27f, 0.21f, 0.21f, 0.23f };
            drawTableRow(widths, cells, false);
        }

        private static String cell(String[] parts, int index) {
            return index < parts.length ? parts[index].trim() : "—";
        }

        private void drawTableRow(float[] proportions, String[] cells, boolean header) throws IOException {
            drawTableRow(proportions, cells, header, java.util.Set.of());
        }

        private void drawTableRow(float[] proportions, String[] cells, boolean header,
                java.util.Set<Integer> boldColumns) throws IOException {
            List<List<String>> wrapped = new ArrayList<>(cells.length);
            float[] widths = new float[cells.length];
            int maxLines = 1;
            for (int index = 0; index < cells.length; index++) {
                widths[index] = CONTENT_WIDTH * proportions[index];
                List<String> cellLines = wrap(header || boldColumns.contains(index) ? bold : regular, BODY_SIZE - 0.5f,
                        cells[index].isBlank() ? "—" : cells[index], widths[index] - 10);
                wrapped.add(cellLines);
                maxLines = Math.max(maxLines, cellLines.size());
            }
            float height = maxLines * LEADING + 8;
            ensure(height);
            float x = MARGIN;
            if (header) fill(MARGIN, y - height, CONTENT_WIDTH, height, PALE_TEAL);
            for (int index = 0; index < cells.length; index++) {
                stroke(x, y, x, y - height, RULE, 0.45f);
                for (int row = 0; row < wrapped.get(index).size(); row++) {
                    text(header || boldColumns.contains(index) ? bold : regular, BODY_SIZE - 0.5f, x + 5,
                            y - 13 - row * LEADING, wrapped.get(index).get(row), INK);
                }
                x += widths[index];
            }
            stroke(x, y, x, y - height, RULE, 0.45f);
            stroke(MARGIN, y - height, PAGE_WIDTH - MARGIN, y - height, RULE, 0.45f);
            y -= height;
        }

        private void drawDoctorBlock(String doctor, String issuedAt) throws IOException {
            float height = 66;
            ensure(height + 8);
            y -= 8;
            float x = PAGE_WIDTH - MARGIN - 180;
            centeredAt(bold, 9.5f, x + 90, y, "BÁC SĨ KHÁM BỆNH", INK);
            y -= 42;
            centeredAt(bold, 10, x + 90, y, doctor, INK);
            y -= 14;
            text(regular, 8, MARGIN, y, "Phát hành: " + issuedAt, MUTED);
            y -= 12;
        }

        private void ensure(float height) throws IOException {
            if (y - height < FOOTER_LIMIT) startPage(false);
        }

        private void finish() throws IOException {
            if (content != null) {
                content.close();
                content = null;
            }
        }

        private void drawFooters(String version) throws IOException {
            for (int index = 0; index < pages.size(); index++) {
                try (PDPageContentStream footer = new PDPageContentStream(document, pages.get(index),
                        PDPageContentStream.AppendMode.APPEND, true)) {
                    footer.setStrokingColor(TEAL);
                    footer.setLineWidth(0.8f);
                    footer.moveTo(MARGIN, 34);
                    footer.lineTo(PAGE_WIDTH - MARGIN, 34);
                    footer.stroke();
                    writeText(footer, regular, 7.5f, MARGIN, 22,
                            "OTCMS  ·  Phiên bản " + version, MUTED);
                    String pageNumber = "Trang " + (index + 1) + "/" + pages.size();
                    writeText(footer, regular, 7.5f,
                            PAGE_WIDTH - MARGIN - width(regular, 7.5f, pageNumber), 22, pageNumber, MUTED);
                }
            }
        }

        private void centered(PDFont font, float size, float baseline, String value, Color color) throws IOException {
            centeredAt(font, size, PAGE_WIDTH / 2, baseline, value, color);
        }

        private void centeredAt(PDFont font, float size, float centerX, float baseline, String value, Color color)
                throws IOException {
            text(font, size, centerX - width(font, size, supportedText(font, value)) / 2, baseline, value, color);
        }

        private void text(PDFont font, float size, float x, float baseline, String value) throws IOException {
            text(font, size, x, baseline, value, INK);
        }

        private void text(PDFont font, float size, float x, float baseline, String value, Color color)
                throws IOException {
            writeText(content, font, size, x, baseline, supportedText(font, value), color);
        }

        private void fill(float x, float bottom, float width, float height, Color color) throws IOException {
            content.setNonStrokingColor(color);
            content.addRect(x, bottom, width, height);
            content.fill();
        }

        private void stroke(float x1, float y1, float x2, float y2, Color color, float lineWidth) throws IOException {
            content.setStrokingColor(color);
            content.setLineWidth(lineWidth);
            content.moveTo(x1, y1);
            content.lineTo(x2, y2);
            content.stroke();
        }

        private static void writeText(PDPageContentStream stream, PDFont font, float size, float x,
                float baseline, String value, Color color) throws IOException {
            stream.beginText();
            stream.setFont(font, size);
            stream.setNonStrokingColor(color);
            stream.newLineAtOffset(x, baseline);
            stream.showText(value);
            stream.endText();
        }
    }
}
