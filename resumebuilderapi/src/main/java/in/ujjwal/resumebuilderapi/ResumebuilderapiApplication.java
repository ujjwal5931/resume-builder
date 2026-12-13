package in.ujjwal.resumebuilderapi;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.data.mongodb.config.EnableMongoAuditing;

@SpringBootApplication
@EnableMongoAuditing
public class ResumebuilderapiApplication {

    public static void main(String[] args) {
        SpringApplication.run(ResumebuilderapiApplication.class, args);
    }
}
