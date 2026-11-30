package fu.fa26.sep490.g58.otcms_be.common.validation;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class ProfileFieldFormatTest {
    @ParameterizedTest
    @ValueSource(strings = {"Lê Thiện Quang", "Nguyễn Văn A", "O'Neil", "Anne-Marie", "Trần Thị B."})
    void acceptsRealNames(String name) {
        assertEquals(true, PersonNameFormat.isValid(name), name);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "A", "Le123", "Quang!!!", "!@#$%", "12345", "Le@Quang", "Le_Quang", " Le", "-Le",
            "Le<script>", "Quang%20"})
    void rejectsDigitsSymbolsAndBadShapes(String name) {
        assertEquals(false, PersonNameFormat.isValid(name), name);
    }

    @ParameterizedTest
    @CsvSource({"CCCD,012345678901,true", "CCCD,12345678901,false", "CCCD,01234567890a,false",
            "CCCD,0123 4567 8901,false", "PASSPORT,B1234567,true", "PERSONAL_ID,ab12cd34,true",
            "PASSPORT,B12-34567,false", "PASSPORT,!!!!!!,false", "PASSPORT,B123,false"})
    void checksDocumentNumberByType(String type, String number, boolean expected) {
        assertEquals(expected, IdentityDocumentFormat.isValid(type, number), type + " " + number);
    }
}
