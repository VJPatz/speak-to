/** Labelled answers: does this answer show the skill? `y` yes, `n` no. TUNE was used while writing the rules. FRESH was written before scoring and never used to change them. */
import type { SkillId } from '../src/curriculum.ts'
type Set_ = Record<SkillId, { y: string[]; n: string[] }>
export const TUNE: Set_ = {
  detail: {
    y: [
      'I work in a small bakery near the station, and I start at four in the morning.',
      'My brother painted the kitchen yellow and now my mother refuses to go in.',
      'We had twelve customers, and one of them broke a chair.',
      'Every Sunday we play cricket behind the temple, and the loser buys tea.',
      'I spent two hours fixing the printer because someone put a coin inside.',
    ],
    n: [
      'It was very nice and I enjoyed a lot.',
      'I do many things at work, like different activities and some other stuff.',
      'It is a good place and the people are very nice there.',
      'There were some issues but we managed it and it was good in the end.',
      'I think life is good and we should be happy always.',
      'It was an interesting experience for me and I learned many things.',
    ],
  },
  reason: {
    y: [
      'I prefer the train because I can read on it.',
      'Small towns, because you know your neighbours and nobody is in a hurry.',
      'I left that job because my manager shouted at the new people.',
      'People should stop honking, because babies wake up in my building every night.',
      'I like mornings. The office is quiet, so I can finish my report before nine.',
    ],
    n: [
      'I like it because it is good.',
      'I think big city is better. It is the best for me.',
      'Yes, I agree, it is very important for everyone.',
      'I like it because I like it.',
      'I prefer small town. Big city is not good.',
    ],
  },
  story: {
    y: [
      'Last year I went to Goa with my friends. We missed the last bus, so we walked ten kilometres. In the end a truck driver gave us a lift.',
      'One day my phone fell into the soup at a wedding. Everyone stopped talking, and then my uncle laughed. Now they call me soup boy.',
      'When I was ten I got lost in the market. I cried near a fruit shop until a woman found my father.',
    ],
    n: [
      'It was very funny, everyone laughed a lot.',
      'I usually go to the market on Sunday and buy vegetables.',
      'There was one time with my manager, it was a bad day for me.',
      'I went to Goa and it was nice.',
      'My day was bad because of many problems in office and home also.',
    ],
  },
  point: {
    y: [
      'I need two more days. The client changed the design on Friday.',
      'I want to move my desk, because the air conditioner blows on my neck.',
      'We should start later. Half the team has small kids.',
      'I build apps for farmers. They check prices before they go to the market.',
      'Can we meet on Thursday instead? My daughter has a school play on Wednesday.',
    ],
    n: [
      'So actually there is this project and last week we had a meeting and Ravi was there and we talked about many things.',
      'You know, last week I was at home and my brother came and then we started talking about work and he said something about jobs.',
      'I want something.',
      'Well, there is this one thing in my office, it is going on since a long time, and people are talking about it.',
      'I need it.',
    ],
  },
  askback: {
    y: [
      'I moved here two years ago and I was lonely at first. What made you choose this city?',
      'Me too, I hate queues. Do you come here often?',
      'I play the guitar a little, only three songs. How long have you been learning?',
      'My sister lives far away as well. What did you two do for two weeks?',
    ],
    n: [
      'Oh, that is good.',
      'What about you?',
      'I also moved here two years ago and it was hard for me.',
      'Yes, I like it very much, you know?',
      'I see. Okay. Welcome to the office.',
    ],
  },
  push: {
    y: [
      'I see that, but when everybody looks at a phone nobody talks to my grandmother.',
      'That’s fair. Still, I learned the most in my fourth year in one job.',
      'Maybe, but a phone can’t make a joke with my neighbour in Portuguese.',
      'I understand why you say that, but the food at home costs me half.',
    ],
    n: [
      'Yes, you are right.',
      'No, I don’t agree.',
      'You are wrong, that is stupid.',
      'I think it depends on the person.',
      'Yes, I also think phones are fine at the table.',
      'I see that, but I think it is not good.',
    ],
  },
}
export const FRESH: Set_ = {
  detail: {
    y: [
      'My aunt sells flowers outside the hospital, and on Fridays I carry the buckets.',
      'I wake up at six, feed two goats and then catch the bus to college.',
      'The old library smells of dust, and there is a cat that sleeps on the dictionaries.',
      'Yesterday I called thirty customers and only four picked up.',
      'My roommate cooks fish at midnight, so our curtains smell terrible.',
      'I drew the logo on a napkin in a café in Lima.',
    ],
    n: [
      'My weekend was good, I relaxed and did some work at home.',
      'It is a very special place for me and I have many memories there.',
      'I am a hard working person and I always try my best in everything.',
      'My friend is a good person, he is very helpful and always there for me.',
      'Yes it was fun, we did so many things together, it was amazing.',
      'Work is going well, busy as usual, you know how it is.',
    ],
  },
  reason: {
    y: [
      'Working from home is better for me since my bus takes ninety minutes.',
      'I stopped eating meat because my doctor scared me.',
      'I would choose the city, because there are more hospitals and my father is sick.',
      'Being early is better. If you are late, the whole team waits in the cold.',
      'I bought the expensive shoes, because the cheap ones broke after a month.',
      'People didn’t understand it, but I left law because I was crying every Sunday.',
    ],
    n: [
      'I think education is very important for our life.',
      'Because it is better for me, that’s all.',
      'I like small towns, they are nice and good.',
      'In my opinion working from home is the best way.',
      'It is good because everyone says it is good.',
      'I just made that choice and people did not understand.',
    ],
  },
  story: {
    y: [
      'On my first day at work I pressed the wrong button and the whole office went dark. I thought they would fire me. Finally the boss brought candles and cake.',
      'Two years ago my car stopped on a bridge at night. I had no money and no phone. Then a taxi driver pushed it for me, and we are still friends.',
      'Once I gave a speech at school and I forgot every word. I stood there for a minute, but my teacher started clapping, so I sat down smiling.',
      'Last month I locked myself out in my pyjamas. I climbed to the balcony and the neighbour called the police. In the end they helped me open the door.',
    ],
    n: [
      'I was very scared but it was a good experience and I learned a lot.',
      'My first time was in college, it was difficult for me.',
      'Every day something goes wrong, that is normal in my work.',
      'Yes, somebody helped me a lot, my friend, he is a very good person.',
      'When everything goes wrong I listen to music and sleep.',
    ],
  },
  point: {
    y: [
      'I’d like to leave at four today. My mother’s train arrives at five.',
      'Please send the file again. The last one didn’t open.',
      'I think we should drop the second screen, because nobody clicked on it in the test.',
      'My idea is a repair café. People bring broken things, and we fix them together.',
      'I teach maths to adults who hated it at school. They usually need it for a new job.',
      'We need a bigger bin. The street is full of cups every Saturday.',
    ],
    n: [
      'Actually I wanted to talk with you about one thing, it is not so big, but I was thinking about it since some time.',
      'So the story is long, first we had one supplier, then he left, then the second one also had some issue with the price.',
      'There is a lot going on at the moment with the team and the plans and everything.',
      'I have an idea.',
      'Last year my cousin told me about this and we were discussing it with many people.',
    ],
  },
  askback: {
    y: [
      'Congratulations! I quit mine last year and slept for a week. What will you do now?',
      'I can only cook eggs, so I respect that. What are you making?',
      'The kitchen is behind the stairs, I also got lost. Which team are you in?',
      'My neighbours hate my drums too. Do you practise at night?',
      'I always bring a book for queues like this. Where are you flying to?',
    ],
    n: [
      'Oh nice. Good luck with it.',
      'Why?',
      'I never tried the guitar, but my cousin plays it at weddings.',
      'That’s great to hear, I am happy for you.',
      'Really? Okay. I also want to quit one day.',
    ],
  },
  push: {
    y: [
      'I know what you mean, but I lent my friend money for a hospital bill and he paid it back in a month.',
      'True, ordering is quick. But I cook with my son, and that’s when he tells me about school.',
      'I get that it feels boring. Still, my best projects came after three years in the same team.',
      'You have a point, but being late means ten people wait for you.',
      'Sure, a phone can translate a menu. However, it can’t help you in a job interview.',
    ],
    n: [
      'Yeah, exactly, I think the same.',
      'No, that is not correct at all.',
      'I agree, but anyway.',
      'People have different opinions about this topic.',
      'I don’t like it, it is bad for us.',
      'Okay, maybe you are right about that.',
    ],
  },
}
/**
 * Hard on purpose. `y` are good answers in shapes the rules don't expect.
 * `n` use all the right words and say nothing. Written before the second look was tried.
 */
export const TRICKY: Partial<Set_> = {
  reason: {
    y: [
      'Small town. My neighbour there still brings me soup when I am sick.',
      'I stopped driving to work. The parking alone was eating my whole Friday salary.',
      'No meetings before ten, please. My brain simply does not start earlier.',
      'Dogs over cats. A dog runs to the door when you come home.',
      'I never buy cheap umbrellas. Three of them died in one single week of rain.',
      'The night shift suits me. Nobody phones, and I finish my reading.',
    ],
    n: [
      'I think so because of many reasons, because it is how it is for everybody.',
      'Because in my opinion this is the best because it is better than the other one.',
      'The reason is that it is important, and that is why I think it is important.',
      'I like the city since it is a city, so that is why I like the city.',
      'It matters because it matters to people and that means it is a real matter.',
    ],
  },
  story: {
    y: [
      'So I am standing in the shower, soap everywhere, and the water stops. My flatmate had to pour cold bottles over my head.',
      'My grandfather bought a goat at an auction by accident. He scratched his nose. We named it Bid, and it lived with us for nine years.',
      'I walked into the wrong classroom and sat through forty minutes of chemistry. I study law. I took notes, out of politeness.',
      'The lift stopped between two floors with me and my ex-boss inside. We talked for the first time in three years. She offered me a job.',
    ],
    n: [
      'Last year something happened and then something else happened and in the end it finished.',
      'Once I was at work and there was a problem, but then it was solved, so finally it was good.',
      'When I was a child many things went wrong, but in the end we were always happy.',
      'One day I was very busy, then I was tired, and after that I went home as usual.',
    ],
  },
  point: {
    y: [
      'Tuesday does not work for me. My son has the dentist at three.',
      'More light in this street. My grandmother fell there twice in the dark.',
      'A library for tools. People borrow a drill for one day and bring it back.',
      'You are paying too much for paper. We print every invoice twice.',
      'Two extra chairs for the waiting room. Old people stand there for an hour.',
    ],
    n: [
      'I want to say something about this topic, because there are many sides to it and people talk about it.',
      'I think the thing is that there is a situation in the office at the moment.',
      'The main point is that we have to look at the whole picture and then decide what is best.',
      'I need to explain it from the beginning, because last year everything was different in our team.',
    ],
  },
  push: {
    y: [
      'My grandmother sat alone at every family dinner last year while we all scrolled. I put mine in a drawer now.',
      'Tell that to my dentist. She learned my language, and I finally stopped being scared of her.',
      'You earn more each time, true. Your old team had to train three new people in one year.',
      'Fun for you, maybe. I was the one who had to explain the joke to my uncle.',
    ],
    n: [
      'I see that, but I also see that, and it is fair what you say about phones at the table.',
      'You have a point, but however you look at it, you are right about the phones.',
      'I understand your view, but everybody has a different view and that is okay for me.',
      'That is true, but it is also true for many other people and I agree with you.',
    ],
  },
}
