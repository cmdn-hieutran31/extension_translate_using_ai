(globalThis.GRAMMAR_LESSONS ||= []).push({
    id: 'present-continuous',
    title: 'Present Continuous',
    viTitle: 'Hiện tại tiếp diễn',
    group: 'present',
    groupLabel: 'Hiện tại',
    order: 2,
    reviewed: false,
    md: `## Công thức

| Dạng | Cấu trúc | Ví dụ |
|---|---|---|
| Khẳng định | S + am / is / are + V-ing | They **are playing** football. |
| Phủ định | S + am / is / are + not + V-ing | They **aren't playing** football. |
| Nghi vấn | Am / Is / Are + S + V-ing? | **Are** they **playing** football? |

## Khi nào dùng

- **Đang xảy ra lúc nói:** Look! It **is raining**. → Nhìn kìa! Trời đang mưa.
- **Tạm thời, quanh thời điểm hiện tại:** I **am staying** with a friend this week. → Tuần này tôi ở nhờ nhà bạn.
- **Kế hoạch đã sắp xếp cho tương lai gần:** I **am meeting** Tom tonight. → Tối nay tôi gặp Tom (đã hẹn rồi).
- **Phàn nàn, với always:** He **is always losing** his keys. → Anh ta lúc nào cũng làm mất chìa khoá.

## Dấu hiệu nhận biết

now, right now, at the moment, currently, Look!, Listen!, these days, this week / month, today

## Dễ nhầm với

**Hiện tại đơn** — thói quen, việc lâu dài:

- He usually **walks** to work. → Thói quen.
- He **is taking** the bus this week. → Tạm thời, tuần này.

**Động từ trạng thái** (know, want, need, like, believe, understand, own…) thường không chia tiếp diễn: I **need** a new phone (không nói: I am needing).`,
    exercises: [
        { id: 'present-continuous:1', type: 'conjugate',
          sentence: 'Look! It ___ (rain).',
          answers: ['is raining', "'s raining"],
          explain: '“Look!” → việc đang diễn ra ngay lúc nói → hiện tại tiếp diễn: is + raining.' },
        { id: 'present-continuous:2', type: 'conjugate',
          sentence: 'They ___ (build) a new bridge at the moment.',
          answers: ['are building', "'re building"],
          explain: '“at the moment” → đang diễn ra trong giai đoạn hiện tại → hiện tại tiếp diễn.' },
        { id: 'present-continuous:3', type: 'conjugate',
          sentence: 'I ___ (meet) my teacher tomorrow afternoon. We arranged it last week.',
          answers: ['am meeting', "'m meeting", 'am going to meet', "'m going to meet"],
          explain: 'Cuộc hẹn đã sắp xếp sẵn cho tương lai gần → hiện tại tiếp diễn mang nghĩa tương lai (be going to meet cũng được).' },
        { id: 'present-continuous:4', type: 'conjugate',
          sentence: "She ___ (not / watch) TV right now. She's reading.",
          answers: ["isn't watching", 'is not watching', "'s not watching"],
          explain: '“right now” → đang diễn ra → phủ định của hiện tại tiếp diễn: is not / isn\'t + watching.' },
        { id: 'present-continuous:5', type: 'choose',
          sentence: 'He usually ___ to work, but this week he ___ the bus.',
          options: ['walks / takes', 'is walking / is taking', 'walks / is taking'],
          answer: 2,
          explain: '“usually” → thói quen → hiện tại đơn (walks). “this week” → tạm thời → hiện tại tiếp diễn (is taking).' },
        { id: 'present-continuous:6', type: 'choose',
          sentence: 'I ___ what you mean.',
          options: ['am understanding', 'understand', 'understood'],
          answer: 1,
          explain: '“understand” là động từ trạng thái → không chia tiếp diễn, dùng hiện tại đơn.' },
        { id: 'present-continuous:7', type: 'choose',
          sentence: 'Why ___ so loudly? The baby is sleeping.',
          options: ['do you talk', 'are you talking', 'you are talking'],
          answer: 1,
          explain: 'Hỏi về việc đang xảy ra lúc nói → hiện tại tiếp diễn; câu hỏi đảo “are” lên trước chủ ngữ.' },
        { id: 'present-continuous:8', type: 'fix',
          sentence: 'I am needing a new phone.',
          answers: ['I need a new phone.'],
          explain: '“need” là động từ trạng thái → dùng hiện tại đơn, không dùng tiếp diễn.' },
        { id: 'present-continuous:9', type: 'fix',
          sentence: 'She is study for her exam now.',
          answers: ['She is studying for her exam now.', "She's studying for her exam now."],
          explain: 'Hiện tại tiếp diễn cần đủ hai phần: is + V-ing (studying). Thiếu -ing là sai.' },
    ],
});
