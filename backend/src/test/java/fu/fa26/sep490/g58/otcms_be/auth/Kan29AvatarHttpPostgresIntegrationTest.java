package fu.fa26.sep490.g58.otcms_be.auth;

import fu.fa26.sep490.g58.otcms_be.auth.service.AuthSessionService;
import fu.fa26.sep490.g58.otcms_be.common.storage.InMemoryObjectStorage;
import fu.fa26.sep490.g58.otcms_be.common.storage.ObjectStoragePort;
import fu.fa26.sep490.g58.otcms_be.support.LocalPostgresTest;
import java.net.URI;
import java.net.http.*;
import java.awt.image.BufferedImage;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.zip.CRC32;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.*;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;

/** Separate context: MockMvc csrf() deliberately replaces the CSRF repository on its filter. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@LocalPostgresTest
class Kan29AvatarHttpPostgresIntegrationTest {
    static final String SCHEMA="kan29_http_"+UUID.randomUUID().toString().replace("-", "");
    @DynamicPropertySource static void properties(DynamicPropertyRegistry r) {
        String ephemeral=UUID.randomUUID().toString()+UUID.randomUUID();
        r.add("spring.flyway.schemas",()->SCHEMA);
        r.add("spring.flyway.default-schema",()->SCHEMA);
        r.add("spring.datasource.hikari.schema",()->SCHEMA);
        r.add("app.auth.session-security.jwt-secret",()->ephemeral);
        r.add("app.auth.rate-limit-hmac-secret",()->ephemeral);
    }
    @TestConfiguration(proxyBeanMethods = false)
    static class AvatarStorageTestConfiguration {
        @Bean @Primary ObjectStoragePort avatarObjectStorage() { return new InMemoryObjectStorage(); }
    }
    @Value("${local.server.port}") int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired AuthSessionService sessions;
    final JsonMapper json=JsonMapper.builder().findAndAddModules().build();

    @Test void realServletMultipartHonorsExactTwoMiBAndReturnsSafeOversizeError() throws Exception {
        UUID account=UUID.randomUUID();
        jdbc.update("insert into accounts(id,normalized_email,account_type,status,created_at,updated_at) values (?,?,'PATIENT','ACTIVE',now(),now())",account,account+"@example.test");
        String token=sessions.create(account,"127.0.0.1","kan29-http").body().accessToken();
        var client=HttpClient.newHttpClient();
        var csrfResponse=client.send(HttpRequest.newBuilder(uri("/api/auth/csrf")).GET().build(),HttpResponse.BodyHandlers.ofString());
        assertEquals(200,csrfResponse.statusCode());
        String csrfToken=json.readTree(csrfResponse.body()).path("csrfToken").asString();
        assertFalse(csrfToken.isBlank());
        String boundary="kan29-boundary";
        for(int size:new int[]{2097152,2097153}) {
            byte[] image=pngOfSize(size);
            var body=new java.io.ByteArrayOutputStream();
            body.write(("--"+boundary+"\r\nContent-Disposition: form-data; name=\"photo\"; filename=\"avatar.png\"\r\nContent-Type: image/png\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            body.write(image); body.write(("\r\n--"+boundary+"--\r\n").getBytes(StandardCharsets.US_ASCII));
            String correlation=UUID.randomUUID().toString();
            var request=HttpRequest.newBuilder(uri("/api/v1/me/avatar"))
                    .header("Authorization","Bearer "+token).header("Content-Type","multipart/form-data; boundary="+boundary)
                    .header("Cookie","XSRF-TOKEN="+csrfToken).header("X-CSRF-TOKEN",csrfToken).header("X-Correlation-ID",correlation)
                    .PUT(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray())).build();
            var response=client.send(request,HttpResponse.BodyHandlers.ofString());
            assertEquals(size==2097152?200:400,response.statusCode(),"Upload content size: "+size);
            if(size>2097152) {
                assertEquals("MSG-08",json.readTree(response.body()).path("error").path("code").asString());
                assertEquals(correlation,json.readTree(response.body()).path("error").path("correlationId").asString());
            }
        }
    }
    /** A real 1x1 PNG padded to exactly {@code size} bytes by an ancillary tEXt chunk, so the server can decode it. */
    static byte[] pngOfSize(int size) throws Exception {
        var raw=new java.io.ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(1,1,BufferedImage.TYPE_INT_RGB),"png",raw);
        byte[] png=raw.toByteArray();
        int textLength=size-png.length-20; // chunk framing (length+type+CRC = 12) + "Comment\0" (8)
        if(textLength<0) throw new IllegalArgumentException("size too small for a PNG: "+size);
        byte[] data=new byte[8+textLength];
        System.arraycopy("Comment".getBytes(StandardCharsets.US_ASCII),0,data,0,7);
        java.util.Arrays.fill(data,8,data.length,(byte)'a');
        var chunk=ByteBuffer.allocate(12+data.length);
        chunk.putInt(data.length).put("tEXt".getBytes(StandardCharsets.US_ASCII)).put(data);
        var crc=new CRC32();
        crc.update(chunk.array(),4,4+data.length);
        chunk.putInt((int)crc.getValue());
        byte[] out=new byte[size];
        int iend=png.length-12; // the IEND chunk is the final 12 bytes; the tEXt chunk goes in front of it
        System.arraycopy(png,0,out,0,iend);
        System.arraycopy(chunk.array(),0,out,iend,chunk.capacity());
        System.arraycopy(png,iend,out,iend+chunk.capacity(),12);
        return out;
    }
    URI uri(String path) { return URI.create("http://127.0.0.1:"+port+path); }
}
