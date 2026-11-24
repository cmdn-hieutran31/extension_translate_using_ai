(globalThis.GRAMMAR_LESSONS ||= []).push({
    id: 'present-perfect',
    title: 'Present Perfect',
    viTitle: 'Hiện tại hoàn thành',
    group: 'present',
    groupLabel: 'Hiện tại',
    order: 3,
    reviewed: false,
    md: `## Công thức

| Dạng | Cấu trúc | Ví dụ |
|---|---|---|
| Khẳng định | S + have / has + V3 | She **has finished** her work. |
| Phủ định | S + have / has + not + V3 | She **hasn't finished** her work. |
| Nghi vấn | Have / Has + S + V3? | **Has** she **finished** her work? |

V3 = quá khứ phân từ (worked, gone, seen, written…).

## Khi nào dùng

- **Trải nghiệm, không nói thời điểm:** I **have been** to Japan twice. → Tôi đã đến Nhật hai lần.
- **Bắt đầu trong quá khứ, kéo dài đến bây giờ** (since / for): I **have lived** here since 2015. → Tôi sống ở đây từ năm 2015 (và vẫn đang sống).
- **Vừa xảy ra, kết quả còn ở hiện tại:** I **have lost** my keys. → Tôi làm mất chìa khoá rồi (giờ vẫn chưa tìm thấy).
- **Trong khoảng thời gian chưa kết thúc:** I **have drunk** three cups of coffee today. → Hôm nay tôi đã uống ba cốc cà phê.

## Dấu hiệu nhận biết

just, already, yet, ever, never, since + mốc thời gian, for + khoảng thời gian, so far, recently, up to now, How long…?, This is the first time…

## Dễ nhầm với

**Quá khứ đơn** — có thời điểm xác định đã kết thúc (yesterday, last year, in 2010, … ago):

- I **have seen** that film. → Trải nghiệm, không nói khi nào.
- I **saw** that film last week. → Có thời điểm cụ thể → quá khứ đơn.

**Hiện tại hoàn thành tiếp diễn** — nhấn mạnh quá trình, thời lượng:

- I **have read** the book. → Đã đọc xong.
- I **have been reading** the book. → Đang đọc dở, nhấn mạnh việc đọc.

**since** + mốc (since 2015, since Monday) — **for** + khoảng (for five years, for two hours).`,
    exercises: [
        { id: 'present-perfect:1', type: 'conjugate',
          sentence: 'I ___ (live) here since 2015.',
          answers: ['have lived', "'ve lived", 'have been living', "'ve been living"],
          explain: '“since 2015” → bắt đầu trong quá khứ và vẫn tiếp diễn đến bây giờ → hiện tại hoàn thành. Với live / work / study, dạng tiếp diễn (have been living) cũng đúng.' },
        { id: 'present-perfect:2', type: 'conjugate',
          sentence: 'She ___ (never / see) snow before.',
          answers: ['has never seen', "'s never seen"],
          explain: 'Nói về trải nghiệm (chưa từng) tính đến bây giờ → hiện tại hoàn thành: has + never + seen.' },
        { id: 'present-perfect:3', type: 'conjugate',
          sentence: "We ___ (already / eat) lunch, so we aren't hungry.",
          answers: ['have already eaten', "'ve already eaten"],
          explain: '“already” + kết quả còn ở hiện tại (không đói) → hiện tại hoàn thành; eat → eaten.' },
        { id: 'present-perfect:4', type: 'choose',
          sentence: 'I ___ him three days ago.',
          options: ['have met', 'met', 'have been meeting'],
          answer: 1,
          explain: '“three days ago” là thời điểm xác định trong quá khứ → quá khứ đơn, không dùng hiện tại hoàn thành.' },
        { id: 'present-perfect:5', type: 'choose',
          sentence: 'She ___ to Japan three times.',
          options: ['went', 'has been', 'is going'],
          answer: 1,
          explain: 'Đếm số lần trải nghiệm tính đến hiện tại, không nói khi nào → hiện tại hoàn thành.' },
        { id: 'present-perfect:6', type: 'choose',
          sentence: 'How long ___ your best friend?',
          options: ['do you know', 'have you known', 'did you know'],
          answer: 1,
          explain: '“How long” hỏi khoảng thời gian từ quá khứ đến bây giờ; “know” là động từ trạng thái nên không dùng tiếp diễn → hiện tại hoàn thành.' },
        { id: 'present-perfect:7', type: 'choose',
          sentence: 'This is the first time I ___ sushi.',
          options: ['eat', 'ate', 'have eaten'],
          answer: 2,
          explain: 'Cấu trúc “This is the first time …” luôn đi với hiện tại hoàn thành.' },
        { id: 'present-perfect:8', type: 'fix',
          sentence: 'I have seen him yesterday.',
          answers: ['I saw him yesterday.'],
          explain: '“yesterday” là thời điểm xác định đã kết thúc → quá khứ đơn (saw), không dùng hiện tại hoàn thành.' },
        { id: 'present-perfect:9', type: 'fix',
          sentence: 'He has lived in Hanoi since five years.',
          answers: ['He has lived in Hanoi for five years.', "He's lived in Hanoi for five years."],
          explain: '“five years” là một khoảng thời gian → dùng for. since chỉ đi với mốc thời gian (since 2020).' },
    ],
});
