package com.example.ragbot;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class HelpDocsTest {
  @Test
  void htmlUsesOnlyMatchingExtraction(@TempDir Path directory) throws IOException {
    Path html = Files.writeString(directory.resolve("指南.HTM"), "<p>内容</p>");
    Path cache = HelpDocs.extractedPath(html);
    Files.createDirectories(cache.getParent());
    Files.writeString(cache, "---\nslug: html-guide\ntitle: 指南\nsource: 指南.HTM\n---\n## 章节\n内容");
    HelpDoc doc = HelpDocs.load(directory).getFirst();
    assertThat(IndexBuilder.chunkDocument(doc).getFirst().section()).isEqualTo("章节");
    assertThat(doc.source()).isEqualTo("指南.HTM");
    Files.writeString(html, "changed");
    org.assertj.core.api.Assertions.assertThatThrownBy(() -> HelpDocs.load(directory))
        .isInstanceOf(IOException.class).hasMessageContaining("docs:extract");
    Files.delete(html);
    assertThat(HelpDocs.load(directory)).isEmpty();
  }

  @Test
  void loadsFrontmatterAndSortsDocuments(@TempDir Path directory) throws IOException {
    Files.writeString(
        directory.resolve("second.md"),
        """
        ---
        slug: second
        title: Second
        order: 2
        ---
        Second body
        """,
        StandardCharsets.UTF_8
    );
    Files.writeString(
        directory.resolve("first.md"),
        """
        ---
        slug: first
        title: First
        summary: A summary
        order: 1
        ---
        First body
        """,
        StandardCharsets.UTF_8
    );

    List<HelpDoc> docs = HelpDocs.load(directory);

    assertThat(docs).extracting(HelpDoc::slug).containsExactly("first", "second");
    assertThat(docs.getFirst().title()).isEqualTo("First");
    assertThat(docs.getFirst().summary()).isEqualTo("A summary");
    assertThat(docs.getFirst().content()).isEqualTo("First body");
  }
}
