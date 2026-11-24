(globalThis.GRAMMAR_LESSONS ||= []).push({
    id: 'future-simple',
    title: 'Future Simple',
    viTitle: 'Tương lai đơn',
    group: 'future',
    groupLabel: 'Tương lai',
    order: 1,
    reviewed: false,
    md: `## Công thức

| Dạng | Cấu trúc | Ví dụ |
|---|---|---|
| Khẳng định | S + will + V | I **will call** you tonight. |
| Phủ định | S + will not (won't) + V | I **won't call** you tonight. |
| Nghi vấn | Will + S + V? | **Will** you **call** me tonight? |

Mọi ngôi đều dùng **will** + động từ nguyên mẫu.

## Khi nào dùng

- **Quyết định ngay lúc nói:** The phone is ringing. I**'ll answer** it. → Điện thoại reo. Để tôi nghe.
- **Dự đoán theo ý kiến, không có dấu hiệu rõ ràng:** I think it **will rain** tomorrow. → Tôi nghĩ mai trời sẽ mưa.
- **Lời hứa, đề nghị, yêu cầu:** I **will help** you. / **Will** you **open** the window? → Tôi sẽ giúp bạn. / Bạn mở cửa sổ giúp nhé?

## Dấu hiệu nhận biết

tomorrow, next week / year, soon, in + khoảng thời gian (in two days), I think / I'm sure / probably / perhaps

## Dễ nhầm với

**be going to** — dự định đã có từ trước, hoặc dự đoán có dấu hiệu nhìn thấy:

- I**'ll buy** some milk. → Vừa quyết định lúc nói.
- I**'m going to buy** a car next year. → Dự định có từ trước.
- Look at those clouds! It**'s going to rain**. → Có dấu hiệu rõ ràng.

**Hiện tại tiếp diễn** — kế hoạch đã sắp xếp cụ thể (hẹn giờ, đặt vé):

- I**'m meeting** Lan at 7 tonight. → Đã hẹn rồi.

Sau **when / if / before / after / as soon as** nói về tương lai, dùng hiện tại đơn, không dùng will: I'll call you when I **arrive**.`,
    exercises: [
        { id: 'future-simple:1', type: 'conjugate',
          sentence: 'The phone is ringing. I ___ (answer) it.',
          answers: ['will answer', "'ll answer"],
          explain: 'Quyết định ngay lúc nói (nghe điện thoại reo mới quyết) → will.' },
        { id: 'future-simple:2', type: 'conjugate',
          sentence: 'I think she ___ (pass) the exam.',
          answers: ['will pass', "'ll pass", 'is going to pass', "'s going to pass"],
          explain: '“I think” → dự đoán theo ý kiến cá nhân, không có dấu hiệu cụ thể → thường dùng will (is going to pass cũng chấp nhận được).' },
        { id: 'future-simple:3', type: 'conjugate',
          sentence: "Don't worry. I ___ (not / tell) anyone your secret.",
          answers: ["won't tell", 'will not tell'],
          explain: 'Lời hứa → will; phủ định: will not / won\'t + động từ nguyên mẫu.' },
        { id: 'future-simple:4', type: 'choose',
          sentence: "Look at those dark clouds! It ___ rain.",
          options: ['will', 'is going to', 'rains'],
          answer: 1,
          explain: 'Dự đoán dựa trên dấu hiệu nhìn thấy ngay (mây đen) → be going to.' },
        { id: 'future-simple:5', type: 'choose',
          sentence: "We've bought the tickets. We ___ to Paris next month.",
          options: ['will fly', 'are flying', 'fly'],
          answer: 1,
          explain: 'Kế hoạch đã sắp xếp cụ thể (đã mua vé) → hiện tại tiếp diễn mang nghĩa tương lai.' },
        { id: 'future-simple:6', type: 'choose',
          sentence: '"I\'m hungry." — "Wait, I ___ you a sandwich."',
          options: ['will make', 'am going to make', 'make'],
          answer: 0,
          explain: 'Đề nghị / quyết định ngay khi nghe người kia nói → will.' },
        { id: 'future-simple:7', type: 'choose',
          sentence: 'I ___ a new laptop next month. I\'ve been saving for it.',
          options: ['will buy', 'am going to buy', 'buy'],
          answer: 1,
          explain: 'Dự định đã có từ trước (đã để dành tiền) → be going to.' },
        { id: 'future-simple:8', type: 'fix',
          sentence: 'I will call you when I will arrive.',
          answers: ['I will call you when I arrive.', "I'll call you when I arrive."],
          explain: 'Sau when / if / as soon as nói về tương lai dùng hiện tại đơn: when I arrive, không dùng will.' },
        { id: 'future-simple:9', type: 'fix',
          sentence: 'She will goes to the doctor tomorrow.',
          answers: ['She will go to the doctor tomorrow.', "She'll go to the doctor tomorrow."],
          explain: 'Sau will động từ luôn ở dạng nguyên mẫu (go), không thêm -s/-es.' },
    ],
});
