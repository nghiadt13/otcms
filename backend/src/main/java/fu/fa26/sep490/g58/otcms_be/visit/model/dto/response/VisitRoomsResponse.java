package fu.fa26.sep490.g58.otcms_be.visit.model.dto.response;

import java.util.List;

public class VisitRoomsResponse {
    private final List<VisitRoomResponse> items;
    private final int page;
    private final int size;
    private final long totalItems;
    private final int totalPages;
    private final List<String> availableTypes;

    public VisitRoomsResponse(List<VisitRoomResponse> items) {
        this(items, 0, items.size(), items.size(), items.isEmpty() ? 0 : 1, List.of());
    }

    public VisitRoomsResponse(List<VisitRoomResponse> items, int page, int size, long totalItems,
            int totalPages, List<String> availableTypes) {
        this.items = List.copyOf(items);
        this.page = page;
        this.size = size;
        this.totalItems = totalItems;
        this.totalPages = totalPages;
        this.availableTypes = availableTypes == null ? List.of() : List.copyOf(availableTypes);
    }

    public List<VisitRoomResponse> getItems() { return items; }
    public int getPage() { return page; }
    public int getSize() { return size; }
    public long getTotalItems() { return totalItems; }
    public int getTotalPages() { return totalPages; }
    public List<String> getAvailableTypes() { return availableTypes; }
}
