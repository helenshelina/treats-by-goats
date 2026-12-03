let nextId = 1;

const id = () => Date.now() * 1000 + (nextId++ % 1000);

export function messageUpdate(chatId: string, text: string) {
  return {
    update_id: id(),
    message: {
      message_id: id(),
      date: Math.floor(Date.now() / 1000),
      chat: { id: Number(chatId), type: 'private' },
      from: { id: Number(chatId), is_bot: false, first_name: 'Test' },
      text,
    },
  };
}

export function callbackUpdate(chatId: string, data: string) {
  return {
    update_id: id(),
    callback_query: {
      id: String(id()),
      from: { id: Number(chatId), is_bot: false, first_name: 'Test' },
      message: {
        message_id: id(),
        date: Math.floor(Date.now() / 1000),
        chat: { id: Number(chatId), type: 'private' },
      },
      data,
    },
  };
}
