(globalThis.GRAMMAR_LESSONS ||= []).push({
    id: 'future-perfect',
    title: 'Future Perfect',
    viTitle: 'Tương lai hoàn thành',
    group: 'future',
    groupLabel: 'Tương lai',
    order: 3,
    reviewed: false,
    md: `## Công thức

| Dạng | Cấu trúc | Ví dụ |
|---|---|---|
| Khẳng định | S + will have + V3 | I **will have finished** by 5. |
| Phủ định | S + will not have + V3 | I **won't have finished** by 5. |
| Nghi vấn | Will + S + have + V3? | **Will** you **have finished** by 5? |

## Khi nào dùng

- **Việc sẽ hoàn thành trước một thời điểm trong tương lai:** By 2030, they **will have built** the new airport. → Đến năm 2030 họ sẽ xây xong sân bay mới.
- **Việc sẽ xong trước một việc khác trong tương lai** (việc kia dùng hiện tại đơn): When you get home, I **will have cooked** dinner. → Lúc bạn về đến nhà thì tôi đã nấu xong bữa tối.
- **Tính đến một mốc tương lai thì đã được bao lâu / bao nhiêu:** Next month I **will have worked** here for ten years. → Tháng sau là tôi làm ở đây tròn mười năm.

## Dấu hiệu nhận biết

by + thời điểm tương lai (by 5 pm, by next year, by the time…), before + thời điểm tương lai, by then

## Dễ nhầm với

**Tương lai đơn** — việc diễn ra vào (chứ không phải trước) thời điểm đó:

- I **will finish** the report at 5. → Xong đúng vào lúc 5 giờ.
- I **will have finished** the report by 5. → Trước 5 giờ đã xong.

**Tương lai tiếp diễn** — lúc đó đang làm dở:

- At 5, I **will be writing** the report. → Lúc 5 giờ vẫn đang viết.

Sau **by the time / when / before** dùng hiện tại đơn: By the time you **arrive**, we will have left.`,
    exercises: [
        { id: 'future-perfect:1', type: 'conjugate',
          sentence: 'By 2030, they ___ (build) the new airport.',
          answers: ['will have built', "'ll have built"],
          explain: '“By 2030” → việc hoàn thành trước một mốc tương lai → tương lai hoàn thành; build → built.' },
        { id: 'future-perfect:2', type: 'conjugate',
          sentence: 'By the time you get home, I ___ (cook) dinner.',
          answers: ['will have cooked', "'ll have cooked"],
          explain: '“By the time” → nấu xong trước lúc bạn về (một việc khác trong tương lai) → tương lai hoàn thành.' },
        { id: 'future-perfect:3', type: 'conjugate',
          sentence: 'Next month, I ___ (work) here for ten years.',
          answers: ['will have worked', "'ll have worked", 'will have been working', "'ll have been working"],
          explain: 'Tính đến một mốc tương lai (tháng sau) thì đã được mười năm → tương lai hoàn thành.' },
        { id: 'future-perfect:4', type: 'choose',
          sentence: 'By the time you arrive, the film ___.',
          options: ['will start', 'will have started', 'will be starting'],
          answer: 1,
          explain: '“By the time” → phim đã bắt đầu trước lúc bạn đến → tương lai hoàn thành.' },
        { id: 'future-perfect:5', type: 'choose',
          sentence: 'At 5 pm tomorrow, I ___ the report, so please don\'t disturb me.',
          options: ['will have written', 'will be writing', 'write'],
          answer: 1,
          explain: '“please don\'t disturb me” → lúc 5 giờ vẫn đang viết dở → tương lai tiếp diễn, không phải hoàn thành.' },
        { id: 'future-perfect:6', type: 'choose',
          sentence: "Don't worry, I ___ the dishes before Mom comes home.",
          options: ['will have washed', 'have washed', 'washed'],
          answer: 0,
          explain: 'Xong trước một việc trong tương lai (mẹ về) → tương lai hoàn thành.' },
        { id: 'future-perfect:7', type: 'fix',
          sentence: 'By next year, I will finish my degree.',
          answers: ['By next year, I will have finished my degree.', "By next year, I'll have finished my degree."],
          explain: '“By next year” → nhấn mạnh việc đã xong trước mốc tương lai → nên dùng tương lai hoàn thành (will have finished). Trong văn nói “will finish” vẫn gặp, nhưng không diễn đạt rõ ý “xong trước”.' },
        { id: 'future-perfect:8', type: 'fix',
          sentence: 'By the time you will arrive, we will have left.',
          answers: ['By the time you arrive, we will have left.', "By the time you arrive, we'll have left."],
          explain: 'Sau “by the time” dùng hiện tại đơn (arrive), không dùng will.' },
        { id: 'future-perfect:9', type: 'fix',
          sentence: 'She will have went home by 6 pm.',
          answers: ['She will have gone home by 6 pm.', "She'll have gone home by 6 pm.", 'She will have gone home by 6 p.m.'],
          explain: 'Sau have dùng V3: go → went → gone. “will have went” là sai.' },
    ],
});
