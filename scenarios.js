export const scenarios = [
  {
    id: "child_cut_01",
    title: "Сценарий 1 — ребёнок порезался",
    description:
      "Тренировка звонка: оператор задаёт вопросы, вы отвечаете голосом или текстом.",
    steps: [
      {
        id: "op_hello",
        dispatcherText: "Служба скорой медицинской помощи, слушаю вас!",
        hint:
          "Скажите по смыслу: «Добрый день, мой ребёнок сильно порезал руку».",
        expect: {
          maxFails: 3,
          finalFailText: "ОЙ ДА ИДИТЕ ВЫ",
          finalFailAction: "hangup",
          any: [
            ["ребен", "порез"],
            ["ребен", "рана"],
            ["ребен", "кров"],
            ["ребен", "рук", "порез"],
            ["ребенок", "порез"],
          ],
          minMatches: 1,
          failText:
            "Я вас плохо расслышала. Скажите, что случилось с ребёнком.",
        },
      },
      {
        id: "op_address",
        dispatcherText:
          "Сохраняйте спокойствие, мы поможем вам. Сообщите адрес происшествия, пожалуйста.",
        hint:
          "Назовите улицу и дом (можно как угодно, главное чтобы звучало как адрес).",
        expect: {
          type: "address",
          maxFails: 3,
          finalFailText: "ОЙ ДА ИДИТЕ ВЫ",
          finalFailAction: "hangup",
          failText:
            "Адрес не смогла зафиксировать. Назовите, пожалуйста, улицу и номер дома.",
        },
      },
      {
        id: "op_floor_entrance",
        dispatcherText: "Ваш этаж и подъезд ?",
        hint: "Например: «второй этаж, третий подъезд».",
        expect: {
          type: "floor_entrance",
          maxFails: 3,
          finalFailText: "ОЙ ДА ИДИТЕ ВЫ",
          finalFailAction: "hangup",
          failText:
            "Повторите, пожалуйста: этаж и подъезд.",
        },
      },
      {
        id: "op_age",
        dispatcherText: "Сколько вашему ребенку лет?",
        hint: "Скажите возраст (например: «семь лет» или «7 лет»).",
        expect: {
          type: "age",
          maxFails: 3,
          finalFailText: "ОЙ ДА ИДИТЕ ВЫ",
          finalFailAction: "hangup",
          failText: "Повторите, пожалуйста, сколько лет ребёнку.",
        },
      },
      {
        id: "op_how_happened",
        dispatcherText: "Расскажите подробнее, каким образом произошел порез?",
        hint:
          "Опишите как случилось и что с раной (например: ножницы, глубоко, кровит).",
        expect: {
          maxFails: 3,
          finalFailText: "ОЙ ДА ИДИТЕ ВЫ",
          finalFailAction: "hangup",
          any: [
            ["ножниц"],
            ["нож"],
            ["порез"],
            ["глубок"],
            ["кров"],
            ["рана"],
            ["случайн"],
          ],
          minMatches: 2,
          failText:
            "Мне нужно чуть подробнее: чем порезался и есть ли сильное кровотечение.",
        },
      },
      {
        id: "op_conscious",
        dispatcherText: "Есть признаки потери сознания или сильного болевого шока?",
        hint: "Например: «нет, в сознании» / «нет, сознание ясное».",
        expect: {
          maxFails: 3,
          finalFailText: "ОЙ ДА ИДИТЕ ВЫ",
          finalFailAction: "hangup",
          any: [
            ["нет"],
            ["в созн"],
            ["сознание"],
            ["без созн"],
            ["не терял"],
          ],
          minMatches: 1,
          failText:
            "Уточните, пожалуйста: ребёнок в сознании?",
        },
      },
      {
        id: "op_instructions",
        dispatcherText:
          "Постарайтесь остановить кровотечение чистой тканью или бинтом, приложив её поверх раны и слегка прижмите рукой. Не промывайте рану водой и не накладывайте мази. Держитесь рядом с ребенком, разговаривайте спокойно.",
        hint: "Скажите, что вы поняли: «Я понял(-а)».",
        expect: {
          maxFails: 3,
          finalFailText: "ОЙ ДА ИДИТЕ ВЫ",
          finalFailAction: "hangup",
          any: [["пон"], ["хорошо"], ["сделаю"]],
          minMatches: 1,
          failText: "Подтвердите, пожалуйста: вы меня поняли?",
        },
      },
      {
        id: "op_name_phone",
        dispatcherText: "Ваша фамилия и контактный телефон, пожалуйста.",
        hint:
          "Скажите фамилию и телефон (цифрами).",
        expect: {
          type: "phone",
          maxFails: 3,
          finalFailText: "ОЙ ДА ИДИТЕ ВЫ",
          finalFailAction: "hangup",
          failText:
            "Повторите, пожалуйста, контактный телефон (цифрами).",
        },
      },
      {
        id: "op_finish",
        dispatcherText:
          "Бригада скорой помощи уже направляется к вам. Ждите приезда врачей. Если состояние ухудшится, звоните снова.",
        hint: "Скажите «Спасибо, будем ждать».",
        expect: {
          maxFails: 3,
          finalFailText: "ОЙ ДА ИДИТЕ ВЫ",
          finalFailAction: "hangup",
          any: [["спасиб"], ["будем"], ["ждать"]],
          minMatches: 1,
          failText: "Подтвердите, пожалуйста, что вы меня поняли.",
        },
      },
      {
        id: "op_bye",
        dispatcherText: "До свидания, берегите себя.",
        hint: "Скажите «До свидания».",
        expect: {
          maxFails: 3,
          finalFailText: "ОЙ ДА ИДИТЕ ВЫ",
          finalFailAction: "hangup",
          any: [["до"], ["свидан"]],
          minMatches: 1,
          failText: "До свидания.",
        },
      },
    ],
  },
  {
    id: "scenario_2",
    title: "Сценарий 2 — (заготовка)",
    description: "Добавим позже",
    steps: [],
  },
  {
    id: "scenario_3",
    title: "Сценарий 3 — (заготовка)",
    description: "Добавим позже",
    steps: [],
  },
  {
    id: "scenario_4",
    title: "Сценарий 4 — (заготовка)",
    description: "Добавим позже",
    steps: [],
  },
  {
    id: "scenario_5",
    title: "Сценарий 5 — (заготовка)",
    description: "Добавим позже",
    steps: [],
  },
];

