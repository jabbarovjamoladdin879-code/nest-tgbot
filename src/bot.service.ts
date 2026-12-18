import { Injectable, OnModuleInit } from '@nestjs/common';
import { Bot } from 'node-telegram-bot-api';
import { Users } from './users';

function button(text: string, callback_data: string) {
  return { text, callback_data };
}

const home = button('🏠 Bosh menyu', 'home');
const cancel = button('Bekor qilish', 'home');
const userMenu = [
  [button('✍️ Murojaat yozish', 'write')],
  [button('ℹ️ Qanday ishlaydi?', 'help')],
];
const adminMenu = [
  [button('👥 Foydalanuvchilar', 'list:0')],
  [button('ℹ️ Qanday javob beraman?', 'help')],
];

@Injectable()
export class BotService implements OnModuleInit {
  private users = new Users();
  private recipient?: number;

  onModuleInit() {
    const token = process.env.BOT_TOKEN;
    const admin = Number(process.env.ADMIN_ID);
    if (!token || !Number.isSafeInteger(admin) || admin <= 0) {
      throw new Error('.env faylida BOT_TOKEN va ADMIN_ID ni kiriting');
    }

    const bot = new Bot(token);
    const botId = Number(token.split(':')[0]);

    function send(chat_id: number, text: string, rows?: ReturnType<typeof button>[][]) {
      return bot.api.sendMessage({
        chat_id, text,
        reply_markup: rows ? { inline_keyboard: rows } : undefined,
      });
    }

    const menu = (id: number) => {
      if (id === admin) {
        this.recipient = undefined;
        return send(id, 'Admin menyusi\n\nYangi murojaatlar shu yerga keladi. Javob berish uchun xabar ostidagi tugmani bosing.', adminMenu);
      }
      return send(id, 'Assalomu alaykum!\n\nSavol yoki taklifingizni adminga yuborishingiz mumkin. Javob shu chatga keladi.', userMenu);
    };

    bot.on('callback_query', async ctx => {
      const query = ctx.callbackQuery!;
      await ctx.answerCallbackQuery().catch(() => {});
      const id = query.from.id;
      if (query.message?.chat.type !== 'private' || query.message.chat.id !== id) return;
      const [action, value] = (query.data || '').split(':');

      if (id !== admin) {
        if (action === 'write') return send(id, 'Murojaatingizni bitta matnli xabar qilib yuboring.', [[cancel]]);
        if (action === 'help') return send(id, '1. «Murojaat yozish»ni bosing.\n2. Savolingizni yozib yuboring.\n3. Admin javobini shu chatda kuting.\n\nHar bir matn alohida murojaat sifatida yuboriladi. Admin ismingiz va Telegram ID raqamingizni ko‘radi.', userMenu);
        return menu(id);
      }

      this.recipient = undefined;
      if (action === 'help') {
        return send(id, 'Murojaat ostidagi «Javob berish»ni bosing va javobingizni yozing.\n\nO‘zingiz xabar yuborish uchun «Foydalanuvchilar»ni bosib, ro‘yxatdan ismni tanlang.', adminMenu);
      }

      if (action === 'list') {
        const users = this.users.list;
        if (!users.length) return send(id, 'Hali hech kim botga yozmagan.', [[home]]);
        const page = Number(value);
        const start = page * 8;
        const rows = users.slice(start, start + 8).map(user => [
          button(`${user.name.slice(0, 32)} · ${user.id}`, 'user:' + user.id),
        ]);
        const nav = [];
        if (page > 0) nav.push(button('⬅️ Oldingi', 'list:' + (page - 1)));
        if (start + 8 < users.length) nav.push(button('Keyingi ➡️', 'list:' + (page + 1)));
        if (nav.length) rows.push(nav);
        rows.push([home]);
        return send(id, `Foydalanuvchilar: ${users.length} ta\nSahifa: ${page + 1}/${Math.ceil(users.length / 8)}\n\nIsmni tanlang.`, rows);
      }

      const user = this.users.find(Number(value));
      if (user && action === 'user') {
        const username = user.username ? '@' + user.username : 'Ko‘rsatilmagan';
        return send(id, `Ism: ${user.name}\nUsername: ${username}\nID: ${user.id}`, [
          [button('✉️ Xabar yozish', 'reply:' + user.id)],
          [adminMenu[0][0]], [home],
        ]);
      }
      if (user && action === 'reply') {
        this.recipient = user.id;
        return send(id, `Kimga: ${user.name} (ID: ${user.id})\n\nEndi javobingizni yozib yuboring.`, [[cancel]]);
      }
      return menu(id);
    });

    bot.on('message', async ctx => {
      const msg = ctx.message!;
      if (msg.chat.type !== 'private') return;
      const id = msg.chat.id;
      const text = msg.text?.trim();
      const name = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') || String(id);
      if (id !== admin) this.users.save({ id, name, username: msg.from?.username });

      if (text === '/start' || text === '/menu') return menu(id);
      if (!text || text.length > 3800) return send(id, '3800 belgigacha bo‘lgan matn yuboring.', [[cancel]]);

      if (id === admin) {
        const original = msg.reply_to_message;
        let target = this.recipient;
        if (original) {
          target = original.from?.id === botId
            ? Number(original.text?.match(/^Murojaat ID: (\d+)\n/)?.[1])
            : undefined;
        }
        if (!target) return menu(id);
        this.recipient = undefined;
        await send(target, '📩 Admin javobi:\n\n' + text, userMenu);
        return send(admin, `✅ Xabar yuborildi. ID: ${target}`, adminMenu);
      }

      await send(admin, `Murojaat ID: ${id}\nIsm: ${name}\n\n${text}`, [
        [button('↩️ Javob berish', 'reply:' + id)],
      ]);
      return send(id, '✅ Murojaatingiz adminga yuborildi. Javob shu yerga keladi.', userMenu);
    });

    bot.catch(async (_, ctx) => {
      await ctx.reply({ text: 'Xatolik yuz berdi. /start orqali menyuga qayting.' }).catch(() => {});
    });

    bot.startPolling().catch(() => {
      console.error('Bot ishga tushmadi. Token va internetni tekshiring.');
      process.exitCode = 1;
    });
  }
}
