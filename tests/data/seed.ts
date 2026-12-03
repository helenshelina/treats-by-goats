export const seed = {
  products: {
    brynza: {
      id: '00000000-0000-4000-a000-000000000001',
      name: 'Бринза по-карпатськи',
      price: 160,
      milk: 'goat' as const,
      unit: 'шматочок ~200г',
    },
    coffee: {
      id: '00000000-0000-4000-a000-000000000003',
      name: 'Кавовий',
      price: 200,
      milk: 'goat' as const,
      unit: 'шматочок ~200г',
    },
    halloumi: {
      id: '00000000-0000-4000-a000-000000000005',
      name: "Халумі з м'ятою",
      price: 160,
      milk: 'cow' as const,
      unit: 'шматочок ~200г',
    },
    largeSet: {
      id: '00000000-0000-4000-a000-000000000009',
      name: 'Великий набір',
      price: 800,
      milk: null,
      unit: 'набір ~1кг',
    },
  },
} as const;
