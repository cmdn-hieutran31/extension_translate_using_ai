(globalThis.GRAMMAR_LESSONS ||= []).push({
    id: 'past-simple',
    title: 'Past Simple',
    viTitle: 'Quá khứ đơn',
    group: 'past',
    groupLabel: 'Quá khứ',
    order: 1,
    reviewed: false,
    md: `## Công thức

| Dạng | Cấu trúc | Ví dụ |
|---|---|---|
| Khẳng định | S + V2 / V-ed | She **visited** Hue last year. |
| Phủ định | S + did + not + V | She **didn't visit** Hue last year. |
| Nghi vấn | Did + S + V? | **Did** she **visit** Hue last year? |

Động từ bất quy tắc dùng cột 2 (go → went, see → saw). Với **to be**: was / were.

## Khi nào dùng

- **Việc đã xảy ra và kết thúc tại thời điểm xác định:** I **met** him yesterday. → Tôi gặp anh ấy hôm qua.
- **Chuỗi hành động nối tiếp trong quá khứ:** She **opened** the door, **turned** on the light and **sat** down. → Cô ấy mở cửa, bật đèn rồi ngồi xuống.
- **Thói quen trong quá khứ (nay không còn):** I **walked** to school every day when I was a child. → Hồi nhỏ ngày nào tôi cũng đi bộ đến trường.

## Dấu hiệu nhận biết

yesterday, last night / week / year, … ago, in 2010, when I was…, then, at that time

## Dễ nhầm với

**Hiện tại hoàn thành** — không nói thời điểm, hoặc còn liên quan đến hiện tại:

- I **lost** my keys yesterday. → Có thời điểm → quá khứ đơn.
- I **have lost** my keys. → Không nói khi nào, giờ vẫn chưa thấy → hiện tại hoàn thành.

**Quá khứ tiếp diễn** — việc đang diễn ra (nền) khi việc khác xen vào:

- I **was cooking** when the phone **rang**. → Đang nấu (nền) — điện thoại reo (xen vào, quá khứ đơn).`,
    exercises: [
        { id: 'past-simple:1', type: 'conjugate',
          sentence: 'We ___ (go) to Da Nang last summer.',
          answers: ['went'],
          explain: '“last summer” là thời điểm đã kết thúc → quá khứ đơn; go là bất quy tắc → went.' },
        { id: 'past-simple:2', type: 'conjugate',
          sentence: 'She ___ (not / call) me yesterday.',
          answers: ["didn't call", 'did not call'],
          explain: '“yesterday” → quá khứ đơn. Phủ định: did not / didn\'t + động từ nguyên mẫu (call).' },
        { id: 'past-simple:3', type: 'conjugate',
          sentence: 'When I was a child, I ___ (walk) to school every day.',
          answers: ['walked'],
          explain: 'Thói quen trong quá khứ, nay không còn (“When I was a child”) → quá khứ đơn.' },
        { id: 'past-simple:4', type: 'choose',
          sentence: 'I ___ my keys. Can you help me find them?',
          options: ['lost', 'have lost', 'was losing'],
          answer: 1,
          explain: 'Không nói thời điểm và kết quả còn ở hiện tại (giờ vẫn đang tìm) → hiện tại hoàn thành.' },
        { id: 'past-simple:5', type: 'choose',
          sentence: 'Shakespeare ___ many plays.',
          options: ['has written', 'wrote', 'was writing'],
          answer: 1,
          explain: 'Người đã mất, giai đoạn đã kết thúc hẳn → quá khứ đơn (dù không nói năm cụ thể).' },
        { id: 'past-simple:6', type: 'choose',
          sentence: 'I ___ dinner when the phone rang.',
          options: ['cooked', 'was cooking', 'have cooked'],
          answer: 1,
          explain: 'Việc đang diễn ra (nền) thì việc khác xen vào (rang) → việc nền dùng quá khứ tiếp diễn.' },
        { id: 'past-simple:7', type: 'fix',
          sentence: 'Did you saw the news last night?',
          answers: ['Did you see the news last night?'],
          explain: 'Sau “did” động từ về nguyên mẫu: did … see. Dấu hiệu quá khứ đã nằm ở “did”.' },
        { id: 'past-simple:8', type: 'fix',
          sentence: 'I have bought this phone two years ago.',
          answers: ['I bought this phone two years ago.'],
          explain: '“two years ago” là thời điểm xác định → quá khứ đơn, không dùng hiện tại hoàn thành.' },
        { id: 'past-simple:9', type: 'fix',
          sentence: 'They was very happy at the party.',
          answers: ['They were very happy at the party.'],
          explain: '“They” là số nhiều → quá khứ của to be là were, không phải was.' },
    ],
});
