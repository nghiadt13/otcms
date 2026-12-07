package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.model.entity.StaffProfileJpaEntity;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffProfileRepository;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class OwnStaffProfileServiceImplTest {
    @Test
    void readsOnlyTheAuthenticatedAccountsActiveProfile() {
        var repository = mock(StaffProfileRepository.class);
        var accountId = UUID.randomUUID();
        var actor = new AuthenticatedAccount(accountId, AccountRole.RECEPTIONIST, UUID.randomUUID());
        var profile = new StaffProfileJpaEntity(UUID.randomUUID(), accountId, "Ngọc Anh", "contact@example.com");
        when(repository.findByAccountId(accountId)).thenReturn(Optional.of(profile));
        var service = new OwnStaffProfileServiceImpl(repository);
        assertEquals("Ngọc Anh", service.find(actor).orElseThrow().displayName());
        verify(repository).findByAccountId(accountId);
        profile.remove();
        assertTrue(service.find(actor).isEmpty());
    }
}
