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

// Хранилище данных
const users = {};

// Инициализация пользователя
function initUser(chatId) {
  if (!users[chatId]) {
    users[chatId] = {
      goals: [],
      notifications: true,
      waitingFor: null,
      tempGoal: {}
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
1. Отправьте /add
2. Введите название цели
3. Введите описание (или пропустите)
4. Введите дату дедлайна (ГГГГ-ММ-ДД)

*Просмотр целей:*
/list - все цели
/active - только активные

*Управление:*
/done ID - отметить как выполненную
/delete ID - удалить цель

*Уведомления:*
Бот автоматически напомнит:
• За 7 дней до дедлайна
• За 3 дня до дедлайна
• За 1 день до дедлайна
• В день дедлайна

/notify - отключить уведомления
  `;
  
  bot.sendMessage(chatId, helpMessage, { parse_mode: 'Markdown' });
});

// Команда /add - начало добавления цели
bot.onText(/\/add/, (msg) => {
  const chatId = msg.chat.id;
  initUser(chatId);
  
  users[chatId].waitingFor = 'title';
  users[chatId].tempGoal = {};
  
  bot.sendMessage(chatId, '📝 *Шаг 1/3*\n\nВведите *название* цели:', { parse_mode: 'Markdown' });
});

// Команда /cancel - отмена добавления цели
bot.onText(/\/cancel/, (msg) => {
  const chatId = msg.chat.id;
  initUser(chatId);
  
  users[chatId].waitingFor = null;
  users[chatId].tempGoal = {};
  
  bot.sendMessage(chatId, '❌ Добавление цели отменено');
});

// Обработка сообщений
bot.on('message', (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;
  
  // Пропускаем команды
  if (text.startsWith('/')) return;
  
  initUser(chatId);
  
  const state = users[chatId].waitingFor;
  
  // Шаг 1: Получение названия
  if (state === 'title') {
    users[chatId].tempGoal.title = text.trim();
    users[chatId].waitingFor = 'description';
    
    bot.sendMessage(chatId, 
      '📝 *Шаг 2/3*\n\nВведите *описание* цели\n(или отправьте "-" чтобы пропустить):', 
      { parse_mode: 'Markdown' }
    );
    return;
  }
  
  // Шаг 2: Получение описания
  if (state === 'description') {
    users[chatId].tempGoal.description = text.trim() === '-' ? '' : text.trim();
    users[chatId].waitingFor = 'deadline';
    
    bot.sendMessage(chatId, 
      '📅 *Шаг 3/3*\n\nВведите *дату дедлайна* в формате:\n`ГГГГ-ММ-ДД`\n\n*Примеры:*\n`2025-12-31`\n`2025-01-15`\n\n(или отправьте "-" чтобы пропустить)', 
      { parse_mode: 'Markdown' }
    );
    return;
  }
  
  // Шаг 3: Получение дедлайна
  if (state === 'deadline') {
    let deadline = null;
    
    if (text.trim() !== '-') {
      // Проверка формата даты
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(text.trim())) {
        bot.sendMessage(chatId, 
          '❌ Неверный формат даты!\n\nИспользуйте формат: `ГГГГ-ММ-ДД`\nНапример: `2025-12-31`\n\nПопробуйте снова:', 
          { parse_mode: 'Markdown' }
        );
        return;
      }
      
      // Проверка валидности даты
      const date = new Date(text.trim());
      if (isNaN(date.getTime())) {
        bot.sendMessage(chatId, 
          '❌ Некорректная дата!\n\nПроверьте правильность даты и попробуйте снова:', 
          { parse_mode: 'Markdown' }
        );
        return;
      }
      
      deadline = text.trim();
    }
    
    // Создание цели
    const goal = {
      id: Date.now(),
      title: users[chatId].tempGoal.title,
      description: users[chatId].tempGoal.description,
      deadline: deadline,
      completed: false,
      createdAt: new Date().toISOString()
    };
    
    users[chatId].goals.push(goal);
    users[chatId].waitingFor = null;
    users[chatId].tempGoal = {};
    
    // Формирование ответа
    let response = '✅ *Цель успешно добавлена!*\n\n';
    response += `📌 *Название:* ${goal.title}\n`;
    if (goal.description) response += `📝 *Описание:* ${goal.description}\n`;
    if (goal.deadline) {
      const daysLeft = getDaysLeft(goal.deadline);
      response += `📅 *Дедлайн:* ${formatDate(goal.deadline)}\n`;
      response += `⏰ *Осталось дней:* ${daysLeft}\n`;
    } else {
      response += `📅 *Дедлайн:* не установлен\n`;
    }
    response += `\n🆔 ID: \`${goal.id}\``;
    
    bot.sendMessage(chatId, response, { parse_mode: 'Markdown' });
    return;
  }
});

// Команда /list
bot.onText(/\/list/, (msg) => {
  const chatId = msg.chat.id;
  initUser(chatId);
  
  const goals = users[chatId].goals;
  
  if (goals.length === 0) {
    bot.sendMessage(chatId, '📭 У вас пока нет целей.\n\nДобавьте первую командой: /add');
    return;
  }
  
  let message = '📋 *Все ваши цели:*\n\n';
  
  goals.forEach((goal) => {
    const status = goal.completed ? '✅' : '⏳';
    message += `${status} *${goal.title}*\n`;
    if (goal.description) message += `   📝 ${goal.description}\n`;
    if (goal.deadline) {
      const daysLeft = getDaysLeft(goal.deadline);
      message += `   📅 ${formatDate(goal.deadline)} (${daysLeft >= 0 ? daysLeft + ' дн.' : 'просрочено на ' + Math.abs(daysLeft) + ' дн.'})\n`;
    } else {
      message += `   📅 Без дедлайна\n`;
    }
    message += `   🆔 ID: \`${goal.id}\`\n\n`;
  });
  
  bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
});

// Команда /active
bot.onText(/\/active/, (msg) => {
  const chatId = msg.chat.id;
  initUser(chatId);
  
  const activeGoals = users[chatId].goals.filter(g => !g.completed);
  
  if (activeGoals.length === 0) {
    bot.sendMessage(chatId, '🎉 Нет активных целей!\n\nВсе выполнено или добавьте новую: /add');
    return;
  }
  
  let message = '⏳ *Активные цели:*\n\n';
  
  // Сортировка по дедлайну
  activeGoals.sort((a, b) => {
    if (!a.deadline) return 1;
    if (!b.deadline) return -1;
    return new Date(a.deadline) - new Date(b.deadline);
  });
  
  activeGoals.forEach((goal) => {
    message += `📌 *${goal.title}*\n`;
    if (goal.description) message += `   📝 ${goal.description}\n`;
    if (goal.deadline) {
      const daysLeft = getDaysLeft(goal.deadline);
      const urgency = daysLeft < 0 ? '🔴' : daysLeft <= 3 ? '🔴' : daysLeft <= 7 ? '🟡' : '🟢';
      message += `   ${urgency} ${formatDate(goal.deadline)} (${daysLeft >= 0 ? daysLeft + ' дн.' : 'просрочено!'})\n`;
    } else {
      message += `   📅 Без дедлайна\n`;
    }
    message += `   🆔 ID: \`${goal.id}\`\n\n`;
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
    bot.sendMessage(chatId, '❌ Цель не найдена.\n\nПроверьте ID командой /list');
    return;
  }
  
  if (goal.completed) {
    bot.sendMessage(chatId, '⚠️ Эта цель уже отмечена как выполненная!');
    return;
  }
  
  goal.completed = true;
  goal.completedAt = new Date().toISOString();
  
  bot.sendMessage(chatId, `✅ *Поздравляю!*\n\nЦель "${goal.title}" выполнена! 🎉`, { parse_mode: 'Markdown' });
});

// Команда /delete
bot.onText(/\/delete (.+)/, (msg, match) => {
  const chatId = msg.chat.id;
  const goalId = parseInt(match[1]);
  initUser(chatId);
  
  const goalIndex = users[chatId].goals.findIndex(g => g.id === goalId);
  
  if (goalIndex === -1) {
    bot.sendMessage(chatId, '❌ Цель не найдена.\n\nПроверьте ID командой /list');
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
  
  const overdue = goals.filter(g => {
    if (g.completed || !g.deadline) return false;
    const daysLeft = getDaysLeft(g.deadline);
    return daysLeft < 0;
  }).length;
  
  const message = `
📊 *Ваша статистика:*

📋 Всего целей: ${total}
✅ Выполнено: ${completed}
⏳ Активных: ${active}
🔴 Срочных (≤3 дня): ${urgent}
⚠️ Просроченных: ${overdue}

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
        message = `🔴 *СЕГОДНЯ ДЕДЛАЙН!*\n\n📌 ${goal.title}\n\nНе забудьте завершить цель!`;
      } else if (daysLeft === 1) {
        message = `🟠 *Завтра дедлайн!*\n\n📌 ${goal.title}\n\nОстался 1 день!`;
      } else if (daysLeft === 3) {
        message = `🟡 *До дедлайна 3 дня*\n\n📌 ${goal.title}`;
      } else if (daysLeft === 7) {
        message = `🟢 *До дедлайна неделя*\n\n📌 ${goal.title}`;
      } else if (daysLeft < 0 && daysLeft === -1) {
        message = `⚠️ *Дедлайн просрочен на 1 день!*\n\n📌 ${goal.title}`;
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

// Keep-alive для Render
const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.send('Max GOALS Bot is running! 🎯');
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
