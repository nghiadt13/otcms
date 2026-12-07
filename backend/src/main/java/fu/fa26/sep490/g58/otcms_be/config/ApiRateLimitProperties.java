package fu.fa26.sep490.g58.otcms_be.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.rate-limit")
public class ApiRateLimitProperties {
    private boolean enabled = true;
    private int windowSeconds = 60;
    private int readRequests = 120;
    private int writeRequests = 30;

    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }

    public int getWindowSeconds() { return windowSeconds; }
    public void setWindowSeconds(int windowSeconds) { this.windowSeconds = Math.max(1, windowSeconds); }

    public int getReadRequests() { return readRequests; }
    public void setReadRequests(int readRequests) { this.readRequests = Math.max(1, readRequests); }

    public int getWriteRequests() { return writeRequests; }
    public void setWriteRequests(int writeRequests) { this.writeRequests = Math.max(1, writeRequests); }
}
