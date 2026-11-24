(globalThis.GRAMMAR_LESSONS ||= []).push({
    id: 'present-simple',
    title: 'Present Simple',
    viTitle: 'Hiện tại đơn',
    group: 'present',
    groupLabel: 'Hiện tại',
    order: 1,
    reviewed: false,
    md: `## Công thức

| Dạng | Cấu trúc | Ví dụ |
|---|---|---|
| Khẳng định | S + V / V-s, V-es | She **works** here. |
| Phủ định | S + do / does + not + V | She **doesn't work** here. |
| Nghi vấn | Do / Does + S + V? | **Does** she **work** here? |

Chủ ngữ ngôi thứ 3 số ít (he, she, it, danh từ số ít) → động từ thêm **-s / -es**, và dùng **does**. Với **to be**: am / is / are.

## Khi nào dùng

- **Thói quen, việc lặp lại:** I **drink** coffee every morning. → Tôi uống cà phê mỗi sáng.
- **Sự thật, chân lý:** Water **boils** at 100°C. → Nước sôi ở 100°C.
- **Lịch trình, thời gian biểu cố định:** The train **leaves** at 6 pm. → Tàu chạy lúc 6 giờ tối.
- **Trạng thái** (know, like, want, need, believe, understand…): I **know** the answer. → Tôi biết câu trả lời.

## Dấu hiệu nhận biết

always, usually, often, sometimes, rarely, never, every day / week, once a week, on Mondays

## Dễ nhầm với

**Hiện tại tiếp diễn** — việc đang diễn ra lúc nói, hoặc chỉ tạm thời:

- She **works** in a bank. → Công việc ổn định của cô ấy.
- She **is working** in a bank this summer. → Chỉ tạm thời, mùa hè này.

Động từ trạng thái (know, like, want…) gần như luôn dùng hiện tại đơn, kể cả khi nói về "bây giờ": I **want** some water now (không nói: I am wanting).`,
    exercises: [
        { id: 'present-simple:1', type: 'conjugate',
          sentence: 'She ___ (go) to the gym every Monday.',
          answers: ['goes'],
          explain: '“every Monday” → thói quen lặp lại → hiện tại đơn. Chủ ngữ “she” là ngôi thứ 3 số ít nên go → goes.' },
        { id: 'present-simple:2', type: 'conjugate',
          sentence: 'Water ___ (boil) at 100°C.',
          answers: ['boils'],
          explain: 'Sự thật khoa học, lúc nào cũng đúng → hiện tại đơn. “Water” là danh từ không đếm được, chia như ngôi thứ 3 số ít → boils.' },
        { id: 'present-simple:3', type: 'conjugate',
          sentence: 'My brother ___ (not / like) coffee.',
          answers: ["doesn't like", 'does not like'],
          explain: '“like” là động từ trạng thái → hiện tại đơn. Ngôi thứ 3 số ít, phủ định: does not / doesn\'t + động từ nguyên mẫu (like, không phải likes).' },
        { id: 'present-simple:4', type: 'choose',
          sentence: 'Listen! The baby ___.',
          options: ['cries', 'is crying', 'cried'],
          answer: 1,
          explain: '“Listen!” → việc đang diễn ra ngay lúc nói → hiện tại tiếp diễn, không phải hiện tại đơn.' },
        { id: 'present-simple:5', type: 'choose',
          sentence: 'I ___ the answer now.',
          options: ['know', 'am knowing', 'knew'],
          answer: 0,
          explain: '“know” là động từ trạng thái, không chia tiếp diễn dù có “now” → hiện tại đơn.' },
        { id: 'present-simple:6', type: 'choose',
          sentence: 'The train ___ at 6:30 tomorrow morning.',
          options: ['leaves', 'left', 'has left'],
          answer: 0,
          explain: 'Lịch trình cố định (tàu, xe, lịch học…) dùng hiện tại đơn, kể cả khi nói về tương lai.' },
        { id: 'present-simple:7', type: 'fix',
          sentence: "He don't work on Sundays.",
          answers: ["He doesn't work on Sundays.", 'He does not work on Sundays.'],
          explain: 'Chủ ngữ “he” là ngôi thứ 3 số ít → phủ định dùng doesn\'t, không dùng don\'t.' },
        { id: 'present-simple:8', type: 'fix',
          sentence: 'Does she speaks English?',
          answers: ['Does she speak English?'],
          explain: 'Sau “does” động từ về nguyên mẫu: does … speak. Đuôi -s đã nằm ở “does”.' },
        { id: 'present-simple:9', type: 'fix',
          sentence: 'She usually go to bed at 11 pm.',
          answers: ['She usually goes to bed at 11 pm.', 'She usually goes to bed at 11 p.m.'],
          explain: '“usually” → thói quen → hiện tại đơn; chủ ngữ “she” là ngôi thứ 3 số ít nên go → goes.' },
    ],
});
