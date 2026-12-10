export const mockPort = Number(process.env.EXTERNAL_API_MOCK_PORT ?? 4010);
export const mockBaseUrl = `http://127.0.0.1:${mockPort}`;

export const mockEnv = {
  NOVA_POSHTA_API_URL: `${mockBaseUrl}/novaposhta`,
  TELEGRAM_API_URL: `${mockBaseUrl}/telegram`,
  NP_API_KEY: 'mock-np-api-key',
  NP_SENDER_REF: 'mock-sender-ref',
  NP_SENDER_CONTACT_REF: 'mock-sender-contact-ref',
  NP_SENDER_CITY_REF: 'mock-sender-city-ref',
  NP_SENDER_WAREHOUSE_REF: 'mock-sender-warehouse-ref',
  NP_SENDER_PHONE: '380500000000',
};

export const testSupplierEnv = {
  SUPPLIER_FULL_NAME: 'ФЕРМЕРСЬКЕ ГОСПОДАРСТВО "ТЕСТОВА ФЕРМА"',
  SUPPLIER_SHORT_NAME: 'ФГ «Тестова ферма»',
  SUPPLIER_EDRPOU: '00000000',
  SUPPLIER_IBAN: 'UA000000000000000000000000000',
  SUPPLIER_BANK_NAME: 'АТ «Тестбанк»',
  SUPPLIER_MFO: '000000',
  SUPPLIER_RELEASED_BY: 'Тестенко Т.Т.',
};

export const npTrigger = {
  error: 'mock-np-error',
  down: 'mock-np-down',
} as const;

export const npFixtures = {
  cities: [
    { Ref: 'mock-city-ref-1', Description: 'Київ' },
    { Ref: 'mock-city-ref-2', Description: 'Київець' },
    { Ref: '', Description: 'Без ref' },
  ],
  warehouses: [
    { Ref: 'mock-warehouse-ref-1', Description: 'Відділення №1', Number: '1' },
    { Ref: 'mock-warehouse-ref-2', Description: 'Поштомат №2', Number: '2' },
    { Ref: 'mock-warehouse-ref-3', Description: 'Без номера' },
  ],
  counterpartyRef: 'mock-counterparty-ref',
  contactRef: 'mock-contact-ref',
};
