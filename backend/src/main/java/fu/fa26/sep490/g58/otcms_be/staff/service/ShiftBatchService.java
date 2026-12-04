package fu.fa26.sep490.g58.otcms_be.staff.service;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.ShiftBatchDtos;

public interface ShiftBatchService {
    ShiftBatchDtos.Response create(ShiftBatchDtos.CreateRequest request, AuthenticatedAccount actor,
            String correlationId);

    ShiftBatchDtos.Response copyWeek(ShiftBatchDtos.CopyWeekRequest request, AuthenticatedAccount actor,
            String correlationId);
}
