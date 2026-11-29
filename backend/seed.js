const dotenv = require('dotenv');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const Chat = require('./models/Chat');
const Message = require('./models/Message');
const Report = require('./models/Report');

dotenv.config();

const seed = async () => {
  await connectDB();

  await Promise.all([
    User.deleteMany({}),
    Chat.deleteMany({}),
    Message.deleteMany({}),
    Report.deleteMany({}),
  ]);

  const [admin, archita, rohan, priya] = await User.create([
    {
      name: 'Admin Mentor',
      username: 'admin_mentor',
      email: 'admin@chatbuddy.edu',
      password: 'Password123!',
      role: 'admin',
      about: 'CS Department Coordinator & ChatBuddy Admin',
    },
    {
      name: 'Archita Sharma',
      username: 'archita',
      email: 'archita@chatbuddy.edu',
      password: 'Password123!',
      role: 'user',
      about: 'Building the MERN Capstone Project',
    },
    {
      name: 'Rohan Verma',
      username: 'rohan',
      email: 'rohan@chatbuddy.edu',
      password: 'Password123!',
      role: 'user',
      about: 'Late-night radio & distributed systems',
    },
    {
      name: 'Priya Nair',
      username: 'priya',
      email: 'priya@chatbuddy.edu',
      password: 'Password123!',
      role: 'user',
      about: 'Design systems & typography',
    },
  ]);

  const directChat = await Chat.create({
    chatName: 'Direct Chat',
    isGroupChat: false,
    users: [archita._id, rohan._id],
  });

  const groupChat = await Chat.create({
    chatName: 'CS Capstone Squad',
    description: 'Sprint notes, architecture decisions, and demo prep.',
    isGroupChat: true,
    users: [archita._id, rohan._id, priya._id, admin._id],
    admins: [archita._id],
    groupAdmin: archita._id,
  });

  await Message.create({
    sender: rohan._id,
    content: 'Hey Archita, did you wire up the MongoDB text index for chat search?',
    chat: directChat._id,
    deliveredTo: [rohan._id, archita._id],
    readBy: [rohan._id],
    starredBy: [archita._id],
  });

  const directMsg2 = await Message.create({
    sender: rohan._id,
    content: 'Also ping me when you test the WebRTC call signaling.',
    chat: directChat._id,
    deliveredTo: [rohan._id, archita._id],
    readBy: [rohan._id],
  });

  directChat.latestMessage = directMsg2._id;
  await directChat.save();

  await Message.create({
    sender: admin._id,
    content: 'Kickoff notes are pinned. Drop your API and UI updates in this thread.',
    chat: groupChat._id,
    deliveredTo: [admin._id, archita._id, rohan._id, priya._id],
    readBy: [admin._id, archita._id, rohan._id],
    starredBy: [archita._id],
  });

  const groupMsg2 = await Message.create({
    sender: priya._id,
    content: 'Finished the paper-and-ink design tokens and custom SVG icons.',
    chat: groupChat._id,
    deliveredTo: [priya._id, archita._id],
    readBy: [priya._id],
  });

  groupChat.latestMessage = groupMsg2._id;
  await groupChat.save();

  console.log('Seeded 4 users, 2 chats, and 4 messages.');
  await mongoose.disconnect();
};

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
