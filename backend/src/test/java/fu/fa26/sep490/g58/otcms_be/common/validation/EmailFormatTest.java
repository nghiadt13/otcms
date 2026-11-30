package fu.fa26.sep490.g58.otcms_be.common.validation;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class EmailFormatTest {
    @ParameterizedTest
    @ValueSource(strings = {"nghia@gmail.com", "le.thien-quang@fpt.edu.vn", "a_b+tag@mail.example.org",
            "Quang123@Gmail.com"})
    void acceptsOrdinaryAddresses(String email) {
        assertEquals(true, EmailFormat.isValid(email), email);
    }

    @ParameterizedTest
    @ValueSource(strings = {"le thien quang @gmail.com", "a b@gmail.com", "abc@gm ail.com", "!@#$%@gmail.com",
            "abc!@gmail.com", "a$b@gmail.com", "abc%@gmail.com", "a'b@gmail.com", ".abc@gmail.com", "abc.@gmail.com",
            "a..b@gmail.com", "abc@.gmail.com", "abc@gmail..com", "abc@-gmail.com", "abc@gmail.c", "abc@gmail",
            "a@b@gmail.com", "@gmail.com", "abc@", "tiếng@gmail.com", ""})
    void rejectsSpacesSymbolsAndMalformedShapes(String email) {
        assertEquals(false, EmailFormat.isValid(email), email);
    }

    @ParameterizedTest
    @CsvSource({"65", "300"})
    void rejectsOverlongParts(int localLength) {
        assertEquals(false, EmailFormat.isValid("a".repeat(localLength) + "@gmail.com"));
    }
}
