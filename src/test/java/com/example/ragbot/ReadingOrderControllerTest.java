package com.example.ragbot;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class ReadingOrderControllerTest {
  @Test
  void onlyCompletePermutationsCanChangeTheDocument() {
    assertThat(ReadingOrderController.validate(" [2, 0, 1]\n", 3)).containsExactly(2, 0, 1);
    for (String bad : new String[]{"[0,0,2]", "[0,1]", "[1,2,3]", "[0,1,-1]", "text [0,1,2]", "[0,1,2.0]"}) {
      assertThatThrownBy(() -> ReadingOrderController.validate(bad, 3)).isInstanceOf(ApiRequestException.class);
    }
  }
}
