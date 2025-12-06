// Max GOALS Telegram Bot
const TelegramBot = require('node-telegram-bot-api');
const schedule = require('node-schedule');

// Получаем токен из переменных окружения
const token = process.env.BOT_TOKEN;

if (!token) {
  console.error('❌ BOT_TOKEN не установлен! Добавьте его в Environment Variables на Render');
  process.exit(1);
}

const bot = new TelegramBot(token, { polling: true });

// Хранилище данных (в продакшене используйте базу данных)
const users = {};

// Инициализация пользователя
function initUser(chatId) {
  if (!users[chatId]) {
    users[chatId] = {
      goals: [],
      notifications: true
    };
  }
}

// Форматирование даты
function formatDate(dateString) {
  const date = new Date(dateString);
  return date.toLocaleDateString('ru-RU', { 
    day: '2-digit', 
    month: '2-digit', 
    year: 'numeric' 
  });
}

// Подсчёт дней до дедлайна
function getDaysLeft(deadline) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const deadlineDate = new Date(deadline);
  deadlineDate.setHours(0, 0, 0, 0);
  const diffTime = deadlineDate - today;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays;
}

// Команда /start
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  initUser(chatId);
  
  const welcomeMessage = `
🎯 *Добро пожаловать в Max GOALS Bot!*

Я помогу вам управлять целями и напомню о дедлайнах.

📋 *Доступные команды:*

/add - Добавить новую цель
/list - Показать все цели
/active - Активные цели
/done - Завершить цель
/delete - Удалить цель
/notify - Вкл/выкл уведомления
/stats - Статистика
/help - Помощь

Начните с команды /add для добавления первой цели! 🚀
  `;
  
  bot.sendMessage(chatId, welcomeMessage, { parse_mode: 'Markdown' });
});

// Команда /help
bot.onText(/\/help/, (msg) => {
  const chatId = msg.chat.id;
  
  const helpMessage = `
📖 *Инструкция по использованию:*

*Добавление цели:*
/add
Затем введите: Название | Описание | ГГГГ-ММ-ДД
Пример: Выучить Python | Пройти курс | 2024-12-31

*Просмотр целей:*
/list - все цели
/active - только активные

*Управление:*
/done ID - отметить как выполненную
/delete ID - удалить цель

*Уведомления:*
Бот автоматически напомнит:
- За 7 дней до дедлайна
- За 3 дня до дедлайна
- За 1 день до дедлайна
- В день дедлайна

/notify - отключить уведомления

*Категории целей:*
🔵 Личное | 🟣 Работа | 🟢 Здоровье | 🟠 Обучение
  `;
  
  bot.sendMessage(chatId, helpMessage, { parse_mode: 'Markdown' });
});

// Команда /add - начало добавления цели
bot.onText(/\/add/, (msg) => {
  const chatId = msg.chat.id;
  initUser(chatId);
  
  const message = `
➕ *Добавление новой цели*

Отправьте сообщение в формате:
\`Название | Описание | ГГГГ-ММ-ДД\`

*Пример:*
\`Запустить проект | Разработка MVP | 2024-12-31\`

Или отправьте только название:
\`Выучить английский\`
  `;
  
  bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
  
  users[chatId].waitingFor = 'goal_input';
});

// Обработка ввода новой цели
bot.on('message', (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;
  
  if (text.startsWith('/')) return;
  
  initUser(chatId);
  
  if (users[chatId].waitingFor === 'goal_input') {
    const parts = text.split('|').map(p => p.trim());
    
    if (parts.length === 0) return;
    
    const goal = {
      id: Date.now(),
      title: parts[0] || 'Без названия',
      description: parts[1] || '',
      deadline: parts[2] || null,
      completed: false,
      createdAt: new Date().toISOString()
    };
    
    if (goal.deadline && isNaN(Date.parse(goal.deadline))) {
      bot.sendMessage(chatId, '❌ Неверный формат даты. Используйте ГГГГ-ММ-ДД');
      return;
    }
    
    users[chatId].goals.push(goal);
    users[chatId].waitingFor = null;
    
    let response = `✅ *Цель добавлена!*\n\n`;
    response += `📌 ${goal.title}\n`;
    if (goal.description) response += `📝 ${goal.description}\n`;
    if (goal.deadline) {
      const daysLeft = getDaysLeft(goal.deadline);
      response += `📅 Дедлайн: ${formatDate(goal.deadline)}\n`;
      response += `⏰ Осталось: ${daysLeft} дн.\n`;
    }
    response += `\n🆔 ID: ${goal.id}`;
    
    bot.sendMessage(chatId, response, { parse_mode: 'Markdown' });
  }
});

// Команда /list
bot.onText(/\/list/, (msg) => {
  const chatId = msg.chat.id;
  initUser(chatId);
  
  const goals = users[chatId].goals;
  
  if (goals.length === 0) {
    bot.sendMessage(chatId, '📭 У вас пока нет целей. Добавьте первую: /add');
    return;
  }
  
  let message = '📋 *Все ваши цели:*\n\n';
  
  goals.forEach((goal) => {
    const status = goal.completed ? '✅' : '⏳';
    message += `${status} *${goal.title}*\n`;
    if (goal.description) message += `   ${goal.description}\n`;
    if (goal.deadline) {
      const daysLeft = getDaysLeft(goal.deadline);
      message += `   📅 ${formatDate(goal.deadline)} (${daysLeft} дн.)\n`;
    }
    message += `   🆔 ID: ${goal.id}\n\n`;
  });
  
  bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
});

// Команда /active
bot.onText(/\/active/, (msg) => {
  const chatId = msg.chat.id;
  initUser(chatId);
  
  const activeGoals = users[chatId].goals.filter(g => !g.completed);
  
  if (activeGoals.length === 0) {
    bot.sendMessage(chatId, '🎉 Нет активных целей! Все выполнено или добавьте новую: /add');
    return;
  }
  
  let message = '⏳ *Активные цели:*\n\n';
  
  activeGoals.sort((a, b) => {
    if (!a.deadline) return 1;
    if (!b.deadline) return -1;
    return new Date(a.deadline) - new Date(b.deadline);
  });
  
  activeGoals.forEach((goal) => {
    message += `📌 *${goal.title}*\n`;
    if (goal.description) message += `   ${goal.description}\n`;
    if (goal.deadline) {
      const daysLeft = getDaysLeft(goal.deadline);
      const urgency = daysLeft <= 3 ? '🔴' : daysLeft <= 7 ? '🟡' : '🟢';
      message += `   ${urgency} ${formatDate(goal.deadline)} (${daysLeft} дн.)\n`;
    }
    message += `   🆔 ID: ${goal.id}\n\n`;
  });
  
  bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
});

// Команда /done
bot.onText(/\/done (.+)/, (msg, match) => {
  const chatId = msg.chat.id;
  const goalId = parseInt(match[1]);
  initUser(chatId);
  
  const goal = users[chatId].goals.find(g => g.id === goalId);
  
  if (!goal) {
    bot.sendMessage(chatId, '❌ Цель не найдена. Проверьте ID командой /list');
    return;
  }
  
  goal.completed = true;
  goal.completedAt = new Date().toISOString();
  
  bot.sendMessage(chatId, `✅ Поздравляю! Цель "${goal.title}" выполнена! 🎉`);
});

// Команда /delete
bot.onText(/\/delete (.+)/, (msg, match) => {
  const chatId = msg.chat.id;
  const goalId = parseInt(match[1]);
  initUser(chatId);
  
  const goalIndex = users[chatId].goals.findIndex(g => g.id === goalId);
  
  if (goalIndex === -1) {
    bot.sendMessage(chatId, '❌ Цель не найдена. Проверьте ID командой /list');
    return;
  }
  
  const deleted = users[chatId].goals.splice(goalIndex, 1)[0];
  bot.sendMessage(chatId, `🗑 Цель "${deleted.title}" удалена`);
});

// Команда /notify
bot.onText(/\/notify/, (msg) => {
  const chatId = msg.chat.id;
  initUser(chatId);
  
  users[chatId].notifications = !users[chatId].notifications;
  const status = users[chatId].notifications ? 'включены ✅' : 'выключены ❌';
  
  bot.sendMessage(chatId, `🔔 Уведомления ${status}`);
});

// Команда /stats
bot.onText(/\/stats/, (msg) => {
  const chatId = msg.chat.id;
  initUser(chatId);
  
  const goals = users[chatId].goals;
  const total = goals.length;
  const completed = goals.filter(g => g.completed).length;
  const active = total - completed;
  const urgent = goals.filter(g => {
    if (g.completed || !g.deadline) return false;
    const daysLeft = getDaysLeft(g.deadline);
    return daysLeft <= 3 && daysLeft >= 0;
  }).length;
  
  const message = `
📊 *Ваша статистика:*

📋 Всего целей: ${total}
✅ Выполнено: ${completed}
⏳ Активных: ${active}
🔴 Срочных (до 3 дней): ${urgent}

${completed > 0 ? `🎯 Прогресс: ${Math.round(completed / total * 100)}%` : ''}
  `;
  
  bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
});

// Проверка дедлайнов каждый день в 9:00 UTC
schedule.scheduleJob('0 9 * * *', () => {
  Object.keys(users).forEach(chatId => {
    if (!users[chatId].notifications) return;
    
    const goals = users[chatId].goals.filter(g => !g.completed && g.deadline);
    
    goals.forEach(goal => {
      const daysLeft = getDaysLeft(goal.deadline);
      
      let message = null;
      
      if (daysLeft === 0) {
        message = `🔴 *СЕГОДНЯ ДЕДЛАЙН!*\n📌 ${goal.title}\n\nНе забудьте завершить цель!`;
      } else if (daysLeft === 1) {
        message = `🟠 *Завтра дедлайн!*\n📌 ${goal.title}\n\nОстался 1 день!`;
      } else if (daysLeft === 3) {
        message = `🟡 *До дедлайна 3 дня*\n📌 ${goal.title}`;
      } else if (daysLeft === 7) {
        message = `🟢 *До дедлайна неделя*\n📌 ${goal.title}`;
      } else if (daysLeft < 0) {
        message = `⚠️ *Дедлайн просрочен!*\n📌 ${goal.title}\n\nПросрочено на ${Math.abs(daysLeft)} дн.`;
      }
      
      if (message) {
        bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
      }
    });
  });
});

console.log('🤖 Max GOALS Bot запущен на Render.com!');
console.log('✅ Бот готов к работе');

// Обработка ошибок
bot.on('polling_error', (error) => {
  console.log('Ошибка polling:', error);
});

// Keep-alive для Render (чтобы не засыпал)
const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.send('Max GOALS Bot is running! 🎯');
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});