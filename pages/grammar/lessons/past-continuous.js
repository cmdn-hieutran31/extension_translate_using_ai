(globalThis.GRAMMAR_LESSONS ||= []).push({
    id: 'past-continuous',
    title: 'Past Continuous',
    viTitle: 'Quá khứ tiếp diễn',
    group: 'past',
    groupLabel: 'Quá khứ',
    order: 2,
    reviewed: false,
    md: `## Công thức

| Dạng | Cấu trúc | Ví dụ |
|---|---|---|
| Khẳng định | S + was / were + V-ing | They **were sleeping** at 11 pm. |
| Phủ định | S + was / were + not + V-ing | They **weren't sleeping** at 11 pm. |
| Nghi vấn | Was / Were + S + V-ing? | **Were** they **sleeping** at 11 pm? |

I / he / she / it → **was**; you / we / they → **were**.

## Khi nào dùng

- **Đang diễn ra tại một thời điểm trong quá khứ:** At 8 pm yesterday I **was watching** TV. → 8 giờ tối qua tôi đang xem TV.
- **Việc nền bị việc khác xen vào** (việc xen vào dùng quá khứ đơn): I **was walking** home when it **started** to rain. → Tôi đang đi bộ về thì trời đổ mưa.
- **Hai việc cùng diễn ra song song** (while): She **was reading** while he **was cooking**. → Cô ấy đọc sách trong khi anh ấy nấu ăn.

## Dấu hiệu nhận biết

at + giờ + thời điểm quá khứ (at 8 pm yesterday), at that time, at this time last week, while, when (+ việc xen vào)

## Dễ nhầm với

**Quá khứ đơn** — việc ngắn, đã xong, hoặc chuỗi việc nối tiếp:

- When she arrived, we **were having** dinner. → Lúc cô ấy đến, bữa tối đang diễn ra.
- When she arrived, we **had** dinner. → Cô ấy đến rồi mới bắt đầu ăn (nối tiếp).

**while** thường đi với việc kéo dài (tiếp diễn), **when** thường đi với việc ngắn xen vào (quá khứ đơn).`,
    exercises: [
        { id: 'past-continuous:1', type: 'conjugate',
          sentence: 'At 8 pm yesterday, I ___ (watch) a film.',
          answers: ['was watching'],
          explain: '“At 8 pm yesterday” → đang diễn ra tại một thời điểm cụ thể trong quá khứ → quá khứ tiếp diễn.' },
        { id: 'past-continuous:2', type: 'conjugate',
          sentence: 'They ___ (play) football when it started to rain.',
          answers: ['were playing'],
          explain: 'Việc đang diễn ra (nền) thì trời mưa xen vào → việc nền dùng quá khứ tiếp diễn; “they” → were.' },
        { id: 'past-continuous:3', type: 'conjugate',
          sentence: 'She was reading while her husband ___ (cook).',
          answers: ['was cooking'],
          explain: '“while” nối hai việc kéo dài song song → cả hai dùng quá khứ tiếp diễn.' },
        { id: 'past-continuous:4', type: 'choose',
          sentence: 'When I got home, my brother ___ a game.',
          options: ['played', 'was playing', 'has played'],
          answer: 1,
          explain: 'Lúc tôi về (việc xen vào), em tôi đang chơi dở (việc nền) → quá khứ tiếp diễn.' },
        { id: 'past-continuous:5', type: 'choose',
          sentence: 'She ___ the door, picked up her bag and left.',
          options: ['was opening', 'opened', 'has opened'],
          answer: 1,
          explain: 'Chuỗi hành động ngắn nối tiếp nhau → tất cả dùng quá khứ đơn.' },
        { id: 'past-continuous:6', type: 'choose',
          sentence: 'I ___ the answer, but I didn\'t say anything.',
          options: ['was knowing', 'knew', 'was know'],
          answer: 1,
          explain: '“know” là động từ trạng thái → không chia tiếp diễn, kể cả khi nói về một lúc trong quá khứ → quá khứ đơn (knew).' },
        { id: 'past-continuous:7', type: 'fix',
          sentence: 'While she was cooking, she was cutting her finger.',
          answers: ['While she was cooking, she cut her finger.'],
          explain: 'Nấu ăn là việc nền kéo dài (was cooking); cắt vào tay là việc ngắn, bất ngờ xen vào → quá khứ đơn (cut).' },
        { id: 'past-continuous:8', type: 'fix',
          sentence: 'We was waiting for the bus at 7 am.',
          answers: ['We were waiting for the bus at 7 am.', 'We were waiting for the bus at 7 a.m.'],
          explain: '“We” là số nhiều → were + V-ing, không dùng was.' },
        { id: 'past-continuous:9', type: 'fix',
          sentence: 'I was sleep when you called me.',
          answers: ['I was sleeping when you called me.'],
          explain: 'Quá khứ tiếp diễn cần was + V-ing: was sleeping. “was sleep” là sai cấu trúc.' },
    ],
});
