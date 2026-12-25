import type { SkillId } from './curriculum.ts'

/**
 * Where every question comes from. A talk is one situation from start to end:
 * someone with a life, a view and a reason to ask. Follow-ups, the practice in
 * the middle and the second conversation all stay inside it.
 */
export interface Situation {
  title: string
  /** What the learner reads before starting. */
  scene: string
  /** Who the partner is and what they know. Only the chat model reads this. */
  partner: string
  ask: string
  /** The second conversation: the same person, one step further. */
  again: string
  /** Prepared replies that fit this situation. The light coach uses them. */
  lines: { follow: string[]; push: string[]; share: string[]; answer: string[] }
}

export const SITUATIONS: Record<SkillId, Situation[]> = {
  detail: [
    {
      title: 'A normal day of yours',
      scene: 'An old friend moved away three years ago. They want to know what your life looks like now.',
      partner:
        'You are their old friend. You moved away three years ago and work in a bakery, starting at five in the morning. You miss knowing what their days look like.',
      ask: 'I have no idea what your days look like any more. Take me through yesterday.',
      again: 'And a day off? Walk me through the last one you had.',
      lines: {
        follow: [
          'Who did you see yesterday?',
          'What did you eat, and where?',
          'Which part of the day do you like most?',
        ],
        push: [
          'That could be anyone’s day. What’s different about yours?',
          'Really? I pictured something much quieter.',
        ],
        share: [
          'I start at five now, at the bakery. By noon I smell like bread.',
          'I count trays all morning. Two hundred, on a Saturday.',
        ],
        answer: ['Me? I bake until noon, and then I sleep like a stone.'],
      },
    },
    {
      title: 'A place you like',
      scene: 'A friend is visiting your town next weekend, with one free afternoon. They want your advice.',
      partner:
        'You are visiting their town next weekend with your sister, who hates crowds. You have one free afternoon. You like quiet places and good tea.',
      ask: 'I’m in your town next weekend, with one free afternoon. Where should I go, and what would I see there?',
      again: 'We also need somewhere to eat. Where would you take us, and what’s it like inside?',
      lines: {
        follow: [
          'What’s the first thing I’d see when I walk in?',
          'When is the best time to go?',
          'What do people do there?',
        ],
        push: ['My sister hates crowds. Why would she like it?', 'That could be any town. What’s only there?'],
        share: [
          'Last time I followed a guidebook, and I spent two hours in a gift shop.',
          'We’ve only got one afternoon, and my sister walks very slowly.',
        ],
        answer: ['I like quiet places with good tea and no music.'],
      },
    },
    {
      title: 'What you really do all day',
      scene: 'Your cousin is 22 and thinking about doing what you do. They only know it from films.',
      partner:
        'You are their cousin, 22, working in a phone shop and bored. You are thinking about doing what they do, but you only know it from films.',
      ask: 'I’m thinking about doing what you do. So be honest. What did you actually do this week?',
      again: 'And the worst part? Tell me about one day you wanted to quit.',
      lines: {
        follow: [
          'How long did that take?',
          'Who were you with when you did that?',
          'What’s the first thing you do in the morning?',
        ],
        push: [
          'In films it looks more exciting. What did they leave out?',
          'That sounds easy. What’s the difficult bit?',
        ],
        share: [
          'At the phone shop I explained the same button to nine people today.',
          'My manager says I should decide by the end of the month.',
        ],
        answer: ['Honestly, I’m bored. I sell phone covers all day.'],
      },
    },
  ],
  reason: [
    {
      title: 'City or small town',
      scene: 'A friend could move back to their small town. The house is cheaper, but they love the city.',
      partner:
        'You grew up in a small town and have lived in the city for six years. A house back home costs half as much. You love the city’s night buses and cinemas, and you are leaning towards staying.',
      ask: 'I could move back to my small town. The house costs half as much, but I love the city. Where would you live, and why?',
      again: 'Okay, one more thing. My parents are getting older, and they live there. Does that change your answer?',
      lines: {
        follow: [
          'What would you miss the most?',
          'Would you say the same in ten years?',
          'What did your own family do?',
        ],
        push: [
          'But there’s nothing to do there after eight in the evening.',
          'My brother says the city makes people lonely.',
        ],
        share: [
          'In the small town, everybody knows what I bought at the shop.',
          'My rent goes up every January. I’ve stopped opening the letter.',
        ],
        answer: ['I’m leaning towards the city, but ask me again when the rent is due.'],
      },
    },
    {
      title: 'Something people should stop doing',
      scene: 'Your flatmate comes home annoyed. Somebody shouted into a phone for the whole bus ride.',
      partner:
        'You are their flatmate. A man on your bus shouted into his phone for forty minutes. You are annoyed, but you know you play loud music in the kitchen yourself.',
      ask: 'A man on my bus shouted into his phone for forty minutes. What’s one thing you wish people would stop doing?',
      again: 'Let’s say you can make one rule for everybody in this building. What is it, and why?',
      lines: {
        follow: [
          'When did that last happen to you?',
          'What do you do when somebody does that?',
          'Have you ever told anybody to stop?',
        ],
        push: ['Come on, everybody does that sometimes.', 'Maybe they don’t know it bothers people.'],
        share: [
          'I play music in the kitchen, so I should probably keep quiet.',
          'I now know everything about his cousin’s divorce.',
        ],
        answer: ['Me? I just put my headphones on and suffer.'],
      },
    },
    {
      title: 'A choice nobody understood',
      scene: 'A friend left a safe bank job to open a flower shop. Their family still asks when they’ll go back.',
      partner:
        'You left a safe bank job two years ago to open a flower shop. You earn less and sleep better. Your family still asks when you will go back.',
      ask: 'My family still doesn’t understand why I left the bank to sell flowers. Have you ever made a choice people didn’t understand?',
      again: 'Would you tell a younger person to do the same thing?',
      lines: {
        follow: ['What did your family say?', 'How long did it take you to decide?', 'Do you ever regret it?'],
        push: ['Maybe they were right to worry.', 'My mother would say you were lucky, not clever.'],
        share: ['I earn less now, but I sleep at night.', 'My father still introduces me as the one from the bank.'],
        answer: ['I left because I was counting the hours every single day.'],
      },
    },
  ],
  story: [
    {
      title: 'A day that went wrong',
      scene: 'You’re at a station with someone who missed their train and spilled coffee on their shirt.',
      partner:
        'You have just missed your train and spilled coffee all over your shirt. You are waiting on the platform with them for the next one, and you need cheering up.',
      ask: 'I’ve missed my train, and there’s coffee all over my shirt. Cheer me up. Tell me about a day when everything went wrong for you.',
      again: 'The next train is late too. Tell me one more. What’s the worst journey you’ve ever had?',
      lines: {
        follow: ['And who was with you?', 'What did you do then?', 'So how did it end?'],
        push: ['That’s not so bad. I’ve got coffee in my shoes.', 'Wait, couldn’t you just call somebody?'],
        share: [
          'Last month I got on the right train, in the wrong direction.',
          'My sister says I should leave the house an hour earlier.',
        ],
        answer: ['The next one is in twenty minutes, if we believe the screen.'],
      },
    },
    {
      title: 'The first time you did something',
      scene: 'A friend has their first driving lesson tomorrow, and they can’t sleep.',
      partner: 'Your first driving lesson is tomorrow morning. You are 31, you are nervous, and you can’t sleep.',
      ask: 'My first driving lesson is tomorrow, and I can’t sleep. Tell me about the first time you did something that scared you.',
      again: 'That helps. And the first time you really failed at something? What happened?',
      lines: {
        follow: [
          'What were you afraid would happen?',
          'What did you do the night before?',
          'And how did you feel afterwards?',
        ],
        push: ['Okay, but you were younger. I’m thirty-one.', 'You make it sound easy. Was it?'],
        share: [
          'I’ve watched six videos about parking, and now I’m more afraid.',
          'My brother failed the test four times. He told me today.',
        ],
        answer: ['I’m most afraid of roundabouts. And buses. And people.'],
      },
    },
    {
      title: 'A time someone helped you',
      scene: 'A stranger paid for your friend’s bus ticket yesterday. They can’t stop thinking about it.',
      partner:
        'Yesterday your card didn’t work on the bus, and a stranger paid for you and got off before you could say thank you. You can’t stop thinking about it.',
      ask: 'A stranger paid for my bus ticket yesterday, and I never got to thank her. When did somebody really help you? What happened?',
      again: 'And the other way round? Tell me about a time you helped somebody.',
      lines: {
        follow: ['Did you ever see them again?', 'What would have happened without them?', 'What did you say to them?'],
        push: ['Would you have done the same for them?', 'Most people would have just walked past.'],
        share: [
          'She got off at the next stop. I don’t even know her name.',
          'I paid for somebody’s coffee this morning. It felt strange, and good.',
        ],
        answer: ['She just smiled and said it happens to everybody.'],
      },
    },
  ],
  point: [
    {
      title: 'Something you need from your boss',
      scene: 'Your boss has a meeting in two minutes. You asked to talk.',
      partner:
        'You are their boss: kind, busy, with a meeting in two minutes. You say yes to clear requests, and you need a reason you can repeat to your own boss.',
      ask: 'You wanted to talk to me? I’ve got a meeting in two minutes. What do you need?',
      again: 'Good. My own boss will ask me why. Give me one sentence I can tell her.',
      lines: {
        follow: ['When do you need it by?', 'Who else knows about this?', 'What happens if we don’t do it?'],
        push: ['We tried that last year, and nobody used it.', 'That costs money. Why now?'],
        share: [
          'I’ve got eleven messages, and they all say urgent.',
          'The last person who asked me for something talked for half an hour.',
        ],
        answer: ['It depends. Tell me what you need first.'],
      },
    },
    {
      title: 'Your idea in one minute',
      scene: 'You’re talking to someone who gives a little money to local ideas. They hear ten a day.',
      partner:
        'You run a small fund that gives money to local ideas. You hear ten ideas a day and remember one. You like simple ideas that help real people.',
      ask: 'We give a little money to local ideas, and I hear ten a day. What’s yours?',
      again: 'My colleague just walked in and missed it. Tell her in ten seconds.',
      lines: {
        follow: [
          'Who would use it first?',
          'What would you do with the money?',
          'Who is already doing something like this?',
        ],
        push: ['I heard almost the same idea this morning.', 'Nice, but why would anybody pay for that?'],
        share: [
          'Yesterday somebody talked for twenty minutes, and I still don’t know what she sells.',
          'I only remember the ones I can explain to my mother.',
        ],
        answer: ['It’s a small amount. Enough to try something, not enough to live on.'],
      },
    },
    {
      title: 'One thing the town should fix',
      scene: 'The town can fix one thing this month. You’re standing at the office desk.',
      partner:
        'You work at the town office. There is money to fix one thing this month. Someone else wants a new fountain.',
      ask: 'The town can fix one thing this month. What should it be?',
      again: 'Somebody else wants a new fountain. Why is yours more important?',
      lines: {
        follow: ['How many people does it affect?', 'How long has it been like that?', 'Have you told anybody else?'],
        push: ['Honestly, people have lived with it for years.', 'The fountain would look better in the newspaper.'],
        share: [
          'Last month we painted a bench, and two people wrote to say thank you.',
          'I’ve got forty letters on this desk, and most of them are about dogs.',
        ],
        answer: ['I can’t promise anything, but I write the list.'],
      },
    },
  ],
  askback: [
    {
      title: 'Somebody new at work',
      scene: 'Somebody you’ve never met is standing in the corridor, looking lost.',
      partner:
        'You started in the accounts team on Monday. You moved here from the coast with your dog, Biscuit. You can’t find the kitchen and you don’t know anybody yet.',
      ask: 'Hi, I don’t think we’ve met. I started on Monday, and I still can’t find the kitchen.',
      again: 'Found it, thanks to you. I’m having lunch on my own, though. Everybody’s in a meeting.',
      lines: {
        follow: ['Have you been here long?', 'Where do people have lunch around here?'],
        push: ['Everybody says it gets easier. I’m not so sure yet.'],
        share: [
          'I moved here from the coast two weeks ago, with my dog.',
          'I’m in the accounts team. So far I’ve learned nine names and forgotten eight.',
          'My dog Biscuit hates the lift in our building.',
          'On my first day I sat at somebody else’s desk for an hour.',
        ],
        answer: [
          'I’m from the coast. I miss the sea already, but not the wind.',
          'I’m in accounts. It’s quieter than it sounds.',
        ],
      },
    },
    {
      title: 'Catching up',
      scene: 'You run into an old friend. They’ve just come back from two weeks away.',
      partner:
        'You are an old friend. You’ve just come back from two weeks at your sister’s place. She had twins, a boy and a girl. You slept on the sofa and you are exhausted and happy.',
      ask: 'Hey, long time! I’ve just come back from two weeks at my sister’s. She had twins.',
      again: 'So I’m back at work tomorrow, and honestly, I don’t want to go.',
      lines: {
        follow: ['So what’s new with you?', 'Are you still living in the same place?'],
        push: ['People say two are as easy as one. Those people don’t have twins.'],
        share: [
          'I slept on the sofa, and the babies slept in turns.',
          'The boy only stops crying when somebody sings.',
          'I changed more nappies in two weeks than in my whole life.',
          'My sister hasn’t finished a cup of tea since the first of the month.',
        ],
        answer: [
          'Tired, but good. I can’t stop showing people the photos.',
          'A boy and a girl. They already look angry with each other.',
        ],
      },
    },
    {
      title: 'Small talk in a queue',
      scene: 'You’re waiting at the passport office. The person next to you starts talking.',
      partner:
        'You are waiting at the passport office. You’ve been here forty minutes. Your flight to your brother’s wedding in Lisbon is in three weeks, and your passport has run out.',
      ask: 'This queue isn’t moving at all. I’ve been here for forty minutes, and I fly in three weeks.',
      again: 'Look, we’ve moved two steps. They’ll close before it’s my turn.',
      lines: {
        follow: ['Is this your first time here?', 'How long have you been waiting?'],
        push: ['My neighbour did all this online in ten minutes. I don’t believe him.'],
        share: [
          'My brother is getting married in Lisbon, and I’m holding the rings.',
          'The man at the front has a bag full of papers. That’s never good.',
          'I took a new photo this morning. I look like a criminal.',
          'I’ve never been on a plane on my own before.',
        ],
        answer: [
          'Lisbon, for my brother’s wedding. If I get this passport.',
          'My old one ran out, and I only noticed last night.',
        ],
      },
    },
  ],
  push: [
    {
      title: 'Phones at dinner',
      scene: 'Dinner with a friend. Their phone is on the table, and they think that’s fine.',
      partner:
        'You think phones at the table are fine. Your whole family does it, your father reads the news out loud, and nobody complains. You enjoy arguing about it.',
      ask: 'Honestly, phones at the table are fine. My whole family does it, and nobody complains. Don’t you agree?',
      again: 'Okay, but what about meetings? Everybody checks their phone there too, and I don’t see the problem.',
      lines: {
        follow: ['So what do you do when somebody takes out their phone?', 'Was it different when you were a child?'],
        push: [
          'But my father reads us the news at dinner. It starts conversations.',
          'If I’m bored, the phone isn’t the problem. The dinner is.',
          'You’d check yours too if your sister was about to have a baby.',
          'People said the same about television, and we survived.',
        ],
        share: [
          'Last week my mother sent me a message from the other side of the table.',
          'My record is a whole dinner with one eye on a football match.',
        ],
        answer: ['Yes, even at a restaurant. Especially at a slow one.'],
      },
    },
    {
      title: 'Changing jobs',
      scene: 'A friend has changed jobs four times in six years, and thinks everybody should.',
      partner:
        'You have changed jobs four times in six years, and you earn more each time. You think staying in one job is a waste of time. You enjoy arguing about it.',
      ask: 'I’ve changed jobs four times in six years, and I earn more each time. Staying is a waste of time. Right?',
      again: 'And I never tell my boss I’m looking. Why would I? They’d replace me in a day too.',
      lines: {
        follow: ['How long have you stayed anywhere?', 'What would make you leave?'],
        push: [
          'But nobody ever gave me a pay rise for being loyal.',
          'After a year you’ve learned everything. The rest is repeating it.',
          'My friend stayed twelve years. They let her go with an email.',
          'If the new place is bad, I just leave again.',
        ],
        share: [
          'I’ve still got four company cups at home. None of them match.',
          'My last boss cried when I left. The one before didn’t notice.',
        ],
        answer: ['The best one was the third. I stayed eleven months.'],
      },
    },
    {
      title: 'Why learn languages?',
      scene:
        'A friend is back from Japan. A phone translated everything, so they think learning languages is pointless.',
      partner:
        'You are just back from two weeks in Japan. A translation app did everything for you. You think nobody needs to learn languages any more. You enjoy arguing about it.',
      ask: 'I got through two weeks in Japan with a translation app. Nobody needs to learn languages any more. What do you say?',
      again: 'Then take writing. A machine writes my emails now, and they’re better than mine. Why should I practise?',
      lines: {
        follow: ['When did you last need another language?', 'What would you do if the battery died?'],
        push: [
          'But I ordered dinner, found a doctor and made a friend. All with my phone.',
          'It takes years to learn a language. The app took one minute.',
          'The app gets better every month. I don’t.',
          'People don’t walk to work to keep their legs busy either.',
        ],
        share: [
          'Once it told a waiter I wanted to eat his grandmother.',
          'I learned one word in two weeks. It was “battery”.',
        ],
        answer: ['Yes, for everything. Even at the hospital.'],
      },
    },
  ],
}

/** For a subject of their own there is no script. The scene is a friend who wants to hear about it, and each skill continues it in its own way. */
export const OWN: Record<SkillId, { ask: string; again: string }> = {
  detail: {
    ask: 'Okay, I’m listening. Tell me about it.',
    again: 'Let’s stay with that. If I was standing next to you, what would I see?',
  },
  reason: {
    ask: 'Okay, I’m listening. What do you think about it?',
    again: 'Let’s stay with that. Why should somebody like me care about it?',
  },
  story: {
    ask: 'Okay, I’m listening. What happened?',
    again: 'Let’s stay with that. Tell me about one other day that shows it.',
  },
  point: {
    ask: 'Okay, I’m listening. What’s it about?',
    again: 'Let’s stay with that. A stranger asks you what it’s about. What do you say?',
  },
  askback: {
    ask: 'Okay, I’m listening. What’s going on?',
    again: 'That reminds me. I tried to explain my own work to my mother last week, and she fell asleep.',
  },
  push: {
    ask: 'Okay. Tell me what you think, and I’ll take the other side.',
    again: 'I’ve thought about it, and I’m still not convinced. Try once more.',
  },
}
export const ownScene = 'A friend who has time and wants to understand.'
export const situationBy = (skill: SkillId, title: string) => SITUATIONS[skill]?.find((s) => s.title === title) ?? null
