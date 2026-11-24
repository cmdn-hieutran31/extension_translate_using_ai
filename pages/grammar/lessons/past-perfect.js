(globalThis.GRAMMAR_LESSONS ||= []).push({
    id: 'past-perfect',
    title: 'Past Perfect',
    viTitle: 'Quá khứ hoàn thành',
    group: 'past',
    groupLabel: 'Quá khứ',
    order: 3,
    reviewed: false,
    md: `## Công thức

| Dạng | Cấu trúc | Ví dụ |
|---|---|---|
| Khẳng định | S + had + V3 | The train **had left** when we arrived. |
| Phủ định | S + had + not + V3 | The train **hadn't left** when we arrived. |
| Nghi vấn | Had + S + V3? | **Had** the train **left** when you arrived? |

Mọi ngôi đều dùng **had**.

## Khi nào dùng

- **Việc xảy ra trước một việc / thời điểm khác trong quá khứ** ("quá khứ của quá khứ"): When we arrived, the film **had** already **started**. → Lúc chúng tôi đến, phim đã bắt đầu rồi.
- **Trải nghiệm tính đến một thời điểm trong quá khứ:** I **had never seen** the sea before I was ten. → Trước năm mười tuổi tôi chưa từng thấy biển.
- **Câu tường thuật lùi thì:** She said she **had finished** the report. → Cô ấy nói đã làm xong báo cáo.

## Dấu hiệu nhận biết

before, after, by the time, already, just, never … before, when (+ việc xảy ra sau), by + thời điểm quá khứ

## Dễ nhầm với

**Quá khứ đơn** — khi hai việc chỉ đơn giản nối tiếp theo đúng thứ tự kể:

- When I arrived, she **left**. → Tôi đến, rồi cô ấy đi.
- When I arrived, she **had left**. → Cô ấy đi trước khi tôi đến — tôi không gặp.

Với **before / after** thứ tự đã rõ, nên dùng quá khứ đơn cho cả hai cũng được: She left **before** I arrived.`,
    exercises: [
        { id: 'past-perfect:1', type: 'conjugate',
          sentence: 'When we got to the cinema, the film ___ (already / start).',
          answers: ['had already started', "'d already started"],
          explain: 'Phim bắt đầu trước khi chúng tôi đến (một việc khác trong quá khứ) → quá khứ hoàn thành.' },
        { id: 'past-perfect:2', type: 'conjugate',
          sentence: 'I ___ (never / see) the sea before I was ten.',
          answers: ['had never seen', "'d never seen"],
          explain: 'Trải nghiệm tính đến một mốc trong quá khứ (năm mười tuổi) → quá khứ hoàn thành.' },
        { id: 'past-perfect:3', type: 'conjugate',
          sentence: 'By the time the police arrived, the thief ___ (escape).',
          answers: ['had escaped', "'d escaped"],
          explain: '“By the time” + quá khứ → việc kia đã xong trước đó → quá khứ hoàn thành.' },
        { id: 'past-perfect:4', type: 'choose',
          sentence: 'When I arrived at the party, Tom ___ home, so I didn\'t see him.',
          options: ['went', 'had gone', 'has gone'],
          answer: 1,
          explain: 'Tom về trước khi tôi đến (nên tôi không gặp) → việc xảy ra trước dùng quá khứ hoàn thành.' },
        { id: 'past-perfect:5', type: 'choose',
          sentence: 'She opened the door and ___ in.',
          options: ['had walked', 'walked', 'has walked'],
          answer: 1,
          explain: 'Hai việc nối tiếp đúng thứ tự kể → cả hai dùng quá khứ đơn, không cần quá khứ hoàn thành.' },
        { id: 'past-perfect:6', type: 'choose',
          sentence: 'I ___ my homework, so I went out with my friends.',
          options: ['had finished', 'have finished', 'was finishing'],
          answer: 0,
          explain: 'Làm xong bài trước rồi mới đi chơi (việc trong quá khứ) → việc xong trước dùng quá khứ hoàn thành.' },
        { id: 'past-perfect:7', type: 'fix',
          sentence: 'When I got to the station, the train has already left.',
          answers: ['When I got to the station, the train had already left.'],
          explain: 'Cả câu ở quá khứ; tàu chạy trước lúc tôi đến → had left, không dùng has left.' },
        { id: 'past-perfect:8', type: 'fix',
          sentence: 'He said he has lost his wallet.',
          answers: ['He said he had lost his wallet.'],
          explain: 'Câu tường thuật với “said” thường lùi thì: has lost → had lost. (Giữ “has lost” chỉ được khi việc đó vẫn còn đúng lúc nói — ở bài này hãy luyện lùi thì.)' },
        { id: 'past-perfect:9', type: 'fix',
          sentence: 'I had went to bed before she called.',
          answers: ['I had gone to bed before she called.', "I'd gone to bed before she called."],
          explain: 'Sau had dùng V3 (quá khứ phân từ): go → went → gone. “had went” là sai.' },
    ],
});
