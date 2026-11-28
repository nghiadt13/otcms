package fu.fa26.sep490.g58.otcms_be.servicecatalog.model.dto.response;

import java.util.List;

public record ServicePageResponse(List<ServiceResponse> items, int page, int size, long totalItems, int totalPages) {
    public ServicePageResponse { items = List.copyOf(items); }
}
