(globalThis.GRAMMAR_LESSONS ||= []).push({
    id: 'future-perfect-continuous',
    title: 'Future Perfect Continuous',
    viTitle: 'Tương lai hoàn thành tiếp diễn',
    group: 'future',
    groupLabel: 'Tương lai',
    order: 4,
    reviewed: false,
    md: `## Công thức

| Dạng | Cấu trúc | Ví dụ |
|---|---|---|
| Khẳng định | S + will have been + V-ing | I **will have been working** for 3 hours. |
| Phủ định | S + will not have been + V-ing | I **won't have been working** long. |
| Nghi vấn | Will + S + have been + V-ing? | **Will** you **have been working** long? |

Thì này ít gặp; chủ yếu dùng khi muốn nhấn mạnh **đã kéo dài bao lâu** tính đến một mốc tương lai.

## Khi nào dùng

- **Nhấn mạnh thời lượng tính đến một mốc tương lai:** By June, I **will have been learning** English for five years. → Đến tháng Sáu là tôi đã học tiếng Anh được năm năm.
- **Giải thích tình trạng ở một thời điểm tương lai:** When you get home, you'll be tired because you **will have been driving** all day. → Lúc về đến nhà bạn sẽ mệt vì đã lái xe cả ngày.

## Dấu hiệu nhận biết

for + khoảng thời gian + by / by the time / when + mốc tương lai (by next month … for two years)

## Dễ nhầm với

**Tương lai hoàn thành** — kết quả, số lượng đã xong:

- By June, I **will have written** three books. → Kết quả: ba cuốn.
- By June, I **will have been writing** this book for a year. → Thời lượng: một năm.

**Hiện tại hoàn thành tiếp diễn** — mốc là bây giờ:

- I **have been learning** English for five years. → Tính đến nay.

Động từ trạng thái (know, own, believe…) không dùng tiếp diễn: By June, I **will have known** her for a year.`,
    exercises: [
        { id: 'future-perfect-continuous:1', type: 'conjugate',
          sentence: 'By June, I ___ (learn) English for five years.',
          answers: ['will have been learning', "'ll have been learning"],
          explain: '“By June … for five years” → nhấn mạnh thời lượng tính đến mốc tương lai → tương lai hoàn thành tiếp diễn.' },
        { id: 'future-perfect-continuous:2', type: 'conjugate',
          sentence: "You'll be tired when you arrive because you ___ (drive) all day.",
          answers: ['will have been driving', "'ll have been driving"],
          explain: 'Giải thích tình trạng (mệt) ở thời điểm tương lai bằng một quá trình kéo dài trước đó → tương lai hoàn thành tiếp diễn.' },
        { id: 'future-perfect-continuous:3', type: 'conjugate',
          sentence: 'At midnight, they ___ (play) the game for six hours.',
          answers: ['will have been playing', "'ll have been playing"],
          explain: '“At midnight … for six hours” → thời lượng tính đến một mốc tương lai → tương lai hoàn thành tiếp diễn.' },
        { id: 'future-perfect-continuous:4', type: 'choose',
          sentence: 'By the end of the year, she ___ three novels.',
          options: ['will have been writing', 'will have written', 'will be writing'],
          answer: 1,
          explain: '“three novels” là kết quả đếm được → tương lai hoàn thành, không dùng tiếp diễn.' },
        { id: 'future-perfect-continuous:5', type: 'choose',
          sentence: 'Next month, she ___ at this company for ten years.',
          options: ['will have been working', 'will work', 'is working'],
          answer: 0,
          explain: 'Thời lượng (ten years) tính đến mốc tương lai (next month) → tương lai hoàn thành tiếp diễn.' },
        { id: 'future-perfect-continuous:6', type: 'choose',
          sentence: 'I ___ for this company for three years now.',
          options: ['will have been working', 'have been working', 'will be working'],
          answer: 1,
          explain: '“now” → mốc là hiện tại → hiện tại hoàn thành tiếp diễn, không phải tương lai.' },
        { id: 'future-perfect-continuous:7', type: 'fix',
          sentence: 'By next year, I will have been knowing him for a decade.',
          answers: ['By next year, I will have known him for a decade.', "By next year, I'll have known him for a decade."],
          explain: '“know” là động từ trạng thái → không chia tiếp diễn → tương lai hoàn thành (will have known).' },
        { id: 'future-perfect-continuous:8', type: 'fix',
          sentence: 'By 5 pm, we will have been wait for three hours.',
          answers: ['By 5 pm, we will have been waiting for three hours.', "By 5 pm, we'll have been waiting for three hours.", 'By 5 p.m., we will have been waiting for three hours.'],
          explain: 'Cấu trúc cần will have been + V-ing: waiting. Thiếu -ing là sai.' },
        { id: 'future-perfect-continuous:9', type: 'fix',
          sentence: 'By December, he will be living in Hanoi since ten years.',
          answers: ['By December, he will have been living in Hanoi for ten years.', "By December, he'll have been living in Hanoi for ten years."],
          explain: 'Thời lượng tính đến mốc tương lai → will have been living; “ten years” là khoảng → dùng for, không dùng since.' },
    ],
});
