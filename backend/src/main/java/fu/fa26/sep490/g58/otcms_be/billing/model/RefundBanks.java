package fu.fa26.sep490.g58.otcms_be.billing.model;

import java.util.List;
import java.util.Optional;

/**
 * Banks a patient may receive a refund transfer at. The BIN is the NAPAS bank identifier used in VietQR payloads,
 * so the admin's QR code routes the transfer to the right bank.
 */
public final class RefundBanks {
    public record RefundBank(String bin, String shortName, String name) { }

    private static final List<RefundBank> BANKS = List.of(
            new RefundBank("970436", "Vietcombank", "Ngân hàng TMCP Ngoại thương Việt Nam"),
            new RefundBank("970418", "BIDV", "Ngân hàng TMCP Đầu tư và Phát triển Việt Nam"),
            new RefundBank("970415", "VietinBank", "Ngân hàng TMCP Công thương Việt Nam"),
            new RefundBank("970405", "Agribank", "Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam"),
            new RefundBank("970422", "MB", "Ngân hàng TMCP Quân đội"),
            new RefundBank("970407", "Techcombank", "Ngân hàng TMCP Kỹ thương Việt Nam"),
            new RefundBank("970416", "ACB", "Ngân hàng TMCP Á Châu"),
            new RefundBank("970432", "VPBank", "Ngân hàng TMCP Việt Nam Thịnh Vượng"),
            new RefundBank("970423", "TPBank", "Ngân hàng TMCP Tiên Phong"),
            new RefundBank("970403", "Sacombank", "Ngân hàng TMCP Sài Gòn Thương Tín"),
            new RefundBank("970437", "HDBank", "Ngân hàng TMCP Phát triển TP. Hồ Chí Minh"),
            new RefundBank("970441", "VIB", "Ngân hàng TMCP Quốc tế Việt Nam"),
            new RefundBank("970443", "SHB", "Ngân hàng TMCP Sài Gòn - Hà Nội"),
            new RefundBank("970448", "OCB", "Ngân hàng TMCP Phương Đông"),
            new RefundBank("970440", "SeABank", "Ngân hàng TMCP Đông Nam Á"),
            new RefundBank("970426", "MSB", "Ngân hàng TMCP Hàng Hải Việt Nam"),
            new RefundBank("970431", "Eximbank", "Ngân hàng TMCP Xuất Nhập khẩu Việt Nam"),
            new RefundBank("970449", "LPBank", "Ngân hàng TMCP Lộc Phát Việt Nam"),
            new RefundBank("970428", "Nam A Bank", "Ngân hàng TMCP Nam Á"),
            new RefundBank("970409", "Bac A Bank", "Ngân hàng TMCP Bắc Á"));

    private RefundBanks() { }

    public static List<RefundBank> all() { return BANKS; }

    public static Optional<RefundBank> byBin(String bin) {
        return bin == null ? Optional.empty() : BANKS.stream().filter(bank -> bank.bin().equals(bin)).findFirst();
    }
}
