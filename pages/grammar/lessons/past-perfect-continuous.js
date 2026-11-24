(globalThis.GRAMMAR_LESSONS ||= []).push({
    id: 'past-perfect-continuous',
    title: 'Past Perfect Continuous',
    viTitle: 'Quá khứ hoàn thành tiếp diễn',
    group: 'past',
    groupLabel: 'Quá khứ',
    order: 4,
    reviewed: false,
    md: `## Công thức

| Dạng | Cấu trúc | Ví dụ |
|---|---|---|
| Khẳng định | S + had been + V-ing | She **had been working** for hours. |
| Phủ định | S + had not been + V-ing | She **hadn't been working** long. |
| Nghi vấn | Had + S + been + V-ing? | **Had** she **been working** long? |

## Khi nào dùng

- **Việc kéo dài đến một thời điểm trong quá khứ, nhấn mạnh thời lượng:** We **had been waiting** for an hour when the bus finally came. → Chúng tôi đã đợi suốt một tiếng thì xe buýt mới tới.
- **Giải thích nguyên nhân của một tình trạng trong quá khứ:** The ground was wet because it **had been raining**. → Mặt đất ướt vì trời đã mưa (suốt trước đó).

## Dấu hiệu nhận biết

for + khoảng thời gian, since + mốc, before, until, when (+ việc xảy ra sau), all day / all night — trong câu kể chuyện quá khứ

## Dễ nhầm với

**Quá khứ hoàn thành** — kết quả, số lượng đã xong:

- She **had written** three letters before lunch. → Xong ba lá (kết quả).
- She **had been writing** letters all morning. → Nhấn mạnh cả buổi sáng (quá trình).

**Hiện tại hoàn thành tiếp diễn** — mốc là bây giờ, không phải một thời điểm quá khứ:

- I **have been waiting** for an hour. → Đến bây giờ.
- I **had been waiting** for an hour when he arrived. → Đến lúc anh ấy tới (quá khứ).

Động từ trạng thái (know, own, believe…) không dùng tiếp diễn: I **had known** him for years.`,
    exercises: [
        { id: 'past-perfect-continuous:1', type: 'conjugate',
          sentence: 'We ___ (wait) for an hour when the bus finally came.',
          answers: ['had been waiting', "'d been waiting"],
          explain: 'Việc đợi kéo dài đến một thời điểm trong quá khứ (xe đến), nhấn mạnh thời lượng → quá khứ hoàn thành tiếp diễn.' },
        { id: 'past-perfect-continuous:2', type: 'conjugate',
          sentence: 'The ground was wet because it ___ (rain) all night.',
          answers: ['had been raining', "'d been raining"],
          explain: 'Giải thích nguyên nhân của tình trạng trong quá khứ (đất ướt), mưa kéo dài cả đêm → quá khứ hoàn thành tiếp diễn.' },
        { id: 'past-perfect-continuous:3', type: 'conjugate',
          sentence: 'She was tired because she ___ (work) since 6 am.',
          answers: ['had been working', "'d been working"],
          explain: '“since 6 am” + tình trạng trong quá khứ (mệt) → nhấn mạnh quá trình kéo dài → quá khứ hoàn thành tiếp diễn.' },
        { id: 'past-perfect-continuous:4', type: 'choose',
          sentence: 'By lunchtime she ___ three letters.',
          options: ['had been writing', 'had written', 'has been writing'],
          answer: 1,
          explain: '“three letters” là kết quả đếm được → quá khứ hoàn thành, không dùng tiếp diễn.' },
        { id: 'past-perfect-continuous:5', type: 'choose',
          sentence: 'I ___ for an hour. Where are you?',
          options: ['had been waiting', 'have been waiting', 'was waiting'],
          answer: 1,
          explain: 'Mốc là bây giờ (“Where are you?”) → hiện tại hoàn thành tiếp diễn, không phải quá khứ hoàn thành tiếp diễn.' },
        { id: 'past-perfect-continuous:6', type: 'choose',
          sentence: 'They ___ each other for ten years when they got married.',
          options: ['had been knowing', 'had known', 'were knowing'],
          answer: 1,
          explain: '“know” là động từ trạng thái → không chia tiếp diễn → quá khứ hoàn thành (had known).' },
        { id: 'past-perfect-continuous:7', type: 'fix',
          sentence: 'His eyes were red because he has been crying.',
          answers: ['His eyes were red because he had been crying.'],
          explain: 'Câu kể ở quá khứ (were red) → nguyên nhân kéo dài trước đó dùng had been crying, không dùng has been.' },
        { id: 'past-perfect-continuous:8', type: 'fix',
          sentence: 'I had been knowing her for years before we worked together.',
          answers: ['I had known her for years before we worked together.', "I'd known her for years before we worked together."],
          explain: '“know” là động từ trạng thái → quá khứ hoàn thành (had known), không dùng tiếp diễn.' },
        { id: 'past-perfect-continuous:9', type: 'fix',
          sentence: 'She had been study English for two years before she moved to London.',
          answers: ['She had been studying English for two years before she moved to London.', "She'd been studying English for two years before she moved to London."],
          explain: 'Cấu trúc cần had been + V-ing: had been studying. Thiếu -ing là sai.' },
    ],
});
