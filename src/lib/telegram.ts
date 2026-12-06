type TelegramResponse = {
  ok: boolean;
  description?: string;
};

function getTelegramConfig() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    throw new Error(
      "Konfigurasi Telegram belum lengkap. Isi TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID."
    );
  }

  return { token, chatId };
}

export async function sendTelegramMessage(message: string) {
  if (!message.trim()) {
    throw new Error("Pesan Telegram tidak boleh kosong.");
  }

  const { token, chatId } = getTelegramConfig();
  const response = await fetch(
    `https://api.telegram.org/bot${token}/sendMessage`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: "HTML",
      }),
      cache: "no-store",
    }
  );

  let result: TelegramResponse;
  try {
    result = (await response.json()) as TelegramResponse;
  } catch {
    throw new Error(`Telegram API mengembalikan respons tidak valid (${response.status}).`);
  }

  if (!response.ok || !result.ok) {
    throw new Error(result.description || `Telegram API gagal (${response.status}).`);
  }

  return result;
}
