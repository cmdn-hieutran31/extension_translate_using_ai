(globalThis.GRAMMAR_LESSONS ||= []).push({
    id: 'present-perfect-continuous',
    title: 'Present Perfect Continuous',
    viTitle: 'Hiện tại hoàn thành tiếp diễn',
    group: 'present',
    groupLabel: 'Hiện tại',
    order: 4,
    reviewed: false,
    md: `## Công thức

| Dạng | Cấu trúc | Ví dụ |
|---|---|---|
| Khẳng định | S + have / has + been + V-ing | I **have been waiting** for an hour. |
| Phủ định | S + have / has + not + been + V-ing | I **haven't been waiting** long. |
| Nghi vấn | Have / Has + S + been + V-ing? | **Have** you **been waiting** long? |

## Khi nào dùng

- **Bắt đầu trong quá khứ, kéo dài đến bây giờ, nhấn mạnh thời lượng:** I **have been waiting** for an hour. → Tôi đã đợi suốt một tiếng rồi.
- **Vừa mới dừng, còn để lại dấu vết:** You're out of breath. **Have** you **been running**? → Bạn thở hổn hển thế. Bạn vừa chạy à?
- **Hỏi bao lâu:** How long **have** you **been learning** English? → Bạn học tiếng Anh bao lâu rồi?

## Dấu hiệu nhận biết

for, since, all day / all morning, How long…?, recently, lately

## Dễ nhầm với

**Hiện tại hoàn thành** — kết quả, số lượng đã xong:

- I **have written** three emails. → Đã xong ba email (đếm được kết quả).
- I **have been writing** emails all morning. → Nhấn mạnh quá trình, cả buổi sáng.

**Động từ trạng thái** (know, believe, own, like…) không dùng tiếp diễn, kể cả ở thì này: I **have known** her for years (không nói: have been knowing).`,
    exercises: [
        { id: 'present-perfect-continuous:1', type: 'conjugate',
          sentence: 'I ___ (wait) for the bus for 30 minutes.',
          answers: ['have been waiting', "'ve been waiting"],
          explain: '“for 30 minutes” + việc vẫn đang tiếp diễn, nhấn mạnh thời lượng → hiện tại hoàn thành tiếp diễn.' },
        { id: 'present-perfect-continuous:2', type: 'conjugate',
          sentence: 'Her eyes are red. She ___ (cry).',
          answers: ['has been crying', "'s been crying"],
          explain: 'Việc vừa dừng nhưng còn để lại dấu vết (mắt đỏ) → hiện tại hoàn thành tiếp diễn.' },
        { id: 'present-perfect-continuous:3', type: 'conjugate',
          sentence: 'It ___ (rain) all day, and the streets are flooded.',
          answers: ['has been raining', "'s been raining"],
          explain: '“all day” → kéo dài liên tục đến bây giờ, nhấn mạnh quá trình → hiện tại hoàn thành tiếp diễn.' },
        { id: 'present-perfect-continuous:4', type: 'choose',
          sentence: 'I ___ three emails this morning.',
          options: ['have written', 'have been writing', 'am writing'],
          answer: 0,
          explain: '“three emails” là kết quả đếm được, đã xong → hiện tại hoàn thành, không dùng tiếp diễn.' },
        { id: 'present-perfect-continuous:5', type: 'choose',
          sentence: "I ___ emails all morning, and I'm tired.",
          options: ['have written', 'have been writing', 'write'],
          answer: 1,
          explain: '“all morning” + mệt vì quá trình → nhấn mạnh thời lượng → hiện tại hoàn thành tiếp diễn.' },
        { id: 'present-perfect-continuous:6', type: 'choose',
          sentence: 'We ___ each other since we were children.',
          options: ['have been knowing', 'have known', 'are knowing'],
          answer: 1,
          explain: '“know” là động từ trạng thái → không chia tiếp diễn → hiện tại hoàn thành (have known).' },
        { id: 'present-perfect-continuous:7', type: 'choose',
          sentence: 'How long ___ for this company?',
          options: ['have you been working', 'are you working', 'do you work'],
          answer: 0,
          explain: '“How long” hỏi thời lượng từ quá khứ đến bây giờ → hiện tại hoàn thành tiếp diễn.' },
        { id: 'present-perfect-continuous:8', type: 'fix',
          sentence: 'She has been knowing him for ten years.',
          answers: ['She has known him for ten years.', "She's known him for ten years."],
          explain: '“know” là động từ trạng thái → dùng hiện tại hoàn thành (has known), không dùng tiếp diễn.' },
        { id: 'present-perfect-continuous:9', type: 'fix',
          sentence: 'I have been waiting here since two hours.',
          answers: ['I have been waiting here for two hours.', "I've been waiting here for two hours."],
          explain: '“two hours” là khoảng thời gian → for. since chỉ đi với mốc (since 9 o\'clock).' },
    ],
});
