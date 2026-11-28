package fu.fa26.sep490.g58.otcms_be.visit.model.dto.response;

import java.util.List;

/** Một trang lượt khám khu bệnh nhân. */
public record MyVisitPageResponse(List<MyVisitItemResponse> items, int page, int size,
        long totalItems, int totalPages) { }
