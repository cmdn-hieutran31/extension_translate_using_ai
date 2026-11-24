(globalThis.GRAMMAR_LESSONS ||= []).push({
    id: 'future-continuous',
    title: 'Future Continuous',
    viTitle: 'Tương lai tiếp diễn',
    group: 'future',
    groupLabel: 'Tương lai',
    order: 2,
    reviewed: false,
    md: `## Công thức

| Dạng | Cấu trúc | Ví dụ |
|---|---|---|
| Khẳng định | S + will be + V-ing | I **will be working** at 9 tomorrow. |
| Phủ định | S + will not be + V-ing | I **won't be working** at 9 tomorrow. |
| Nghi vấn | Will + S + be + V-ing? | **Will** you **be working** at 9 tomorrow? |

## Khi nào dùng

- **Đang diễn ra tại một thời điểm trong tương lai:** This time tomorrow I **will be lying** on the beach. → Giờ này ngày mai tôi đang nằm trên bãi biển.
- **Việc sẽ đang diễn ra khi việc khác xảy đến** (việc kia dùng hiện tại đơn): When you arrive, I **will be waiting** at the gate. → Khi bạn đến, tôi sẽ đang đợi ở cổng.
- **Hỏi lịch trình một cách lịch sự:** **Will** you **be using** the car tonight? → Tối nay bạn có dùng xe không?

## Dấu hiệu nhận biết

at this time tomorrow / next week, this time next year, at + giờ + tomorrow, when + hiện tại đơn (việc xen vào)

## Dễ nhầm với

**Tương lai đơn** — việc trọn vẹn, quyết định, dự đoán chung:

- I **will call** you at 8. → Gọi lúc 8 giờ (một việc).
- At 8, I **will be having** dinner. → Lúc 8 giờ đang ăn dở.

**Tương lai hoàn thành** — đã xong trước thời điểm đó:

- At 8, I **will have finished** dinner. → Trước 8 giờ đã ăn xong.`,
    exercises: [
        { id: 'future-continuous:1', type: 'conjugate',
          sentence: 'This time tomorrow, I ___ (fly) to Singapore.',
          answers: ['will be flying', "'ll be flying"],
          explain: '“This time tomorrow” → đang diễn ra tại một thời điểm trong tương lai → tương lai tiếp diễn.' },
        { id: 'future-continuous:2', type: 'conjugate',
          sentence: "Don't call me at 9. I ___ (have) a meeting then.",
          answers: ['will be having', "'ll be having"],
          explain: 'Lúc 9 giờ cuộc họp đang diễn ra dở → tương lai tiếp diễn.' },
        { id: 'future-continuous:3', type: 'conjugate',
          sentence: 'At 7 pm, when your train arrives, we ___ (stand) on the platform right by the exit.',
          answers: ['will be standing', "'ll be standing"],
          explain: 'Lúc tàu đến (7 giờ), việc đứng đợi sẽ đang diễn ra dở → tương lai tiếp diễn: will be standing.' },
        { id: 'future-continuous:4', type: 'choose',
          sentence: 'At 8 pm tonight, I ___ dinner with my family.',
          options: ['will have', 'will be having', 'will have had'],
          answer: 1,
          explain: '“At 8 pm tonight” + việc đang diễn ra dở lúc đó → tương lai tiếp diễn.' },
        { id: 'future-continuous:5', type: 'choose',
          sentence: '"It\'s cold in here." — "OK, I ___ the window."',
          options: ['will be closing', 'will close', 'will have closed'],
          answer: 1,
          explain: 'Đề nghị / quyết định ngay khi nghe người kia nói, một việc trọn vẹn → tương lai đơn, không cần tiếp diễn.' },
        { id: 'future-continuous:6', type: 'choose',
          sentence: 'By 10 pm, I ___ my report, so we can go out then.',
          options: ['will be writing', 'will have written', 'will write'],
          answer: 1,
          explain: '“By 10 pm” → đã xong trước thời điểm đó → tương lai hoàn thành, không phải tiếp diễn.' },
        { id: 'future-continuous:7', type: 'fix',
          sentence: 'This time next week, I will lie on a beach in Phu Quoc.',
          answers: ['This time next week, I will be lying on a beach in Phu Quoc.', "This time next week, I'll be lying on a beach in Phu Quoc."],
          explain: '“This time next week” → đang diễn ra tại thời điểm tương lai → will be lying.' },
        { id: 'future-continuous:8', type: 'fix',
          sentence: 'I will be wait for you at the airport.',
          answers: ['I will be waiting for you at the airport.', "I'll be waiting for you at the airport."],
          explain: 'Tương lai tiếp diễn cần will be + V-ing: will be waiting.' },
        { id: 'future-continuous:9', type: 'fix',
          sentence: 'I will be knowing the results tomorrow.',
          answers: ['I will know the results tomorrow.', "I'll know the results tomorrow."],
          explain: '“know” là động từ trạng thái → không chia tiếp diễn → tương lai đơn (will know).' },
    ],
});
