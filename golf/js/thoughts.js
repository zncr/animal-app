/* What golfers think and feel. Every change of mood goes through GT.feel, which picks a line for the reason, so the player
 * can always read why somebody is happy or cross. Loaded just before golfers.js. */
(function () {
  'use strict';
  const GT = globalThis.GT;

  /* ---------- the lines ---------- */
  // key: {kind: picture in the bubble, d: usual change of mood, rest: seconds before the same person feels it again, lines}.
  // {hole}, {n}, {b}, {beast}, {pro} and {thing} are filled in when the line is used.
  const T = GT.THOUGHTS = {};
  const def = (key, kind, d, rest, ...lines) => { T[key] = { key, kind, d, rest, lines, last: -1 }; };

  // Money
  def('bargain', 'money', 5, 999, 'That was cheap. I keep checking for a catch.', 'I have paid more than this for parking.',
    'At this price I can afford to lose a few balls.',
    'A round for less than lunch. I am coming back with friends.');
  def('fairPrice', 'money', 1, 999, 'A fair price. I have nothing to moan about yet.', 'That seems about right for what you get.',
    'Reasonable. My wallet barely noticed.');
  def('dear', 'money', -7, 999, 'That is a lot of money for some grass.', 'For this price I expected a butler.', 'The green fee stung a bit.',
    'I could have bought a second-hand boat.',
    'Pricey. The greens had better be made of velvet.');
  def('robbery', 'money', -16, 999, 'The green fee is daylight robbery, and it is a nice day for it.',
    'I asked if that was the price for the year. It was not.', 'I have paid less for holidays.',
    'They charge like a wounded rhino here.');
  def('tooDear', 'money', -22, 999, 'I am not paying that. I will go home and hit balls at the shed.',
    'At that price I would rather watch golf on television.', 'I turned round at the till. My bank would thank me.');
  def('dearFood', 'money', -4, 60, 'That sausage roll cost more than my hat.', 'The lemonade must have come first class.',
    'I have eaten a very small, very expensive pie.', 'I am keeping the wrapper as an investment.');
  def('noFood', 'money', -5, 60, 'I looked at the price of a sandwich and decided I was not hungry.', 'I am hungry, but not that hungry.',
    'I put the pie back. We both know why.');
  def('lineFood', 'clock', -2, 12, 'The queue at {b} is longer than the fourth hole.', 'Somebody at the front is asking what is in the sausage rolls.', 'I joined this line as a young golfer.');
  def('leftLine', 'clock', -5, 30, 'I gave up on {b}. The pies were nearly within reach.', 'Too long a line. I shall eat my scorecard.', 'I left the line at {b}. My stomach has not forgiven me.');
  def('lineLoo', 'toilet', -3, 10, 'There is a line for {b}. I am crossing everything.', 'Two people in front of me. I am counting to a thousand.', 'Whoever is in there has taken a newspaper.');
  def('leftLoo', 'toilet', -6, 30, 'I gave up on the line for {b}. Do not ask about the bush.', 'The line for {b} did not move. I did.');
  def('sawStar', 'star', 3, 999, 'Was that {who}? It was. I waved. They nearly waved.', 'I am playing behind {who}. My mother will not believe it.', 'I have {who} on my scorecard, in ink.');
  def('staffNice', 'happy', 3, 60, '{who} said hello and asked about my swing. Nobody asks about my swing.', 'I like {who}. I would let {who} carry my bag.', '{who} waved. I waved back with a seven iron.');
  def('staffRude', 'cross', -3, 60, '{who} told me the car park was the best hole for me.', 'I said good morning to {who}. {who} asked what was good about it.', '{who} sighed at my divot. Loudly.');
  def('cheapFood', 'money', 2, 60, 'A cheap pie is a beautiful thing.', 'Lunch cost next to nothing. I had two.', 'At these prices I may live here.');

  // Arriving, and not getting in
  def('hello', 'happy', 0, 999, 'Fresh air, green grass and new socks. Today is the day.', 'I have a good feeling about my swing. It never lasts.',
    'I told work I was at the dentist.',
    'New balls, old swing. Let us see.', 'I have been practising in the garden. Sorry about the greenhouse.',
    'I read a book about putting. The film was better.');
  def('moat', 'water', -20, 999, 'There is water all round the clubhouse. Do they want visitors or not?',
    'I could see the clubhouse. I could not reach it without a boat.', 'I came to play golf, not to storm a castle.');
  def('noHoles', 'cross', -18, 999, 'A golf course with no open holes. It is just a field with prices.',
    'Every hole is shut. I have had a lovely look at a sign.', 'They have no holes open. I brought clubs and everything.');
  def('full', 'clock', -9, 999, 'Fully booked. They need more holes or fewer of us.', 'The queue for the first tee has its own postcode.',
    'No room to play today. Nice shed, though.', 'Turned away at the desk. It is busier than the bank holiday sales.');
  def('tooLate', 'clock', -3, 999, 'I left it too late to get a round in.', 'The starter pointed at the sun and shook his head.');

  // The hole itself
  def('view', 'flower', 4, 34, 'What a view from {hole}. I almost forgot to be nervous.', '{hole} is the prettiest place I have ever hit a bad shot.',
    'I could stand on this tee all day. Do not tell the others.',
    'My aunt would paint {hole}. Badly, but she would.', 'Somebody has thought about how {hole} looks. It shows.',
    'Lovely spot. I may be buried here, at this rate of scoring.');
  def('treesNice', 'tree', 3, 50, 'Proper trees on {hole}. I plan to miss most of them.', 'The trees make {hole} feel like a secret.',
    'Smells of leaves and cut grass. Money cannot bottle that.');
  def('waterNice', 'water', 3, 50, 'The water on {hole} is very pretty. I will be visiting it shortly.', 'Water glitters nicely here. It looks hungry.',
    'I like the pond. I am less sure the pond likes me.');
  def('bloom', 'flower', 3, 50, 'Flower beds. My mother would approve of this course.', 'The flowers on {hole} are doing better than I am.',
    'I stopped to smell the flowers. My partner stopped to sigh.');
  def('ugly', 'sad', -3, 34, '{hole} looks like a car park that gave up.', 'It is a bit bare round here. One tree would be company.',
    'Nothing to look at on {hole} but my own scorecard.', 'I have seen prettier motorway verges than {hole}.',
    'They could plant something. Anything. A shrub.');
  def('wildGreen', 'cross', -3, 60, 'I putted up the green on {hole}. The ball came back to say hello.', 'The green on {hole} has been ironed by somebody with a grudge.', 'I have now putted from every side of {hole}. It is downhill from all of them.');
  def('fineGreen', 'happy', 3, 60, 'The slopes on {hole} are a proper puzzle. I like a green that argues.', 'I aimed a yard left on {hole} and it went in. I shall be telling people for years.');
  def('frontTee', 'happy', 2, 90, 'The front tee. At last, a hole that comes to meet me.', 'I start from the red ones. They are red so that nobody can see me blush.', 'From up here I can almost see the green.');
  def('backTee', 'happy', 2, 90, 'The back tee. This is a proper walk, and I like it.', 'From back here it is a different hole. A longer one, mainly.');
  def('statue', 'star', 2, 80, 'A bronze golfer. His grip is worse than mine.', 'I nodded to the statue. It seemed polite.');
  def('fount', 'water', 2, 80, 'A fountain. I feel richer already.', 'I threw a coin in the fountain and wished for a straight drive.');
  def('funGood', 'heart', 4, 30, '{hole} is a cracking hole. You have to think.', 'I would play {hole} again right now.',
    '{hole} asked me a question. I got it wrong, but I liked being asked.', 'Now that is a golf hole. {hole} gets my vote.',
    'I will be describing {hole} at dinner, shot by shot.', 'Clever hole, {hole}. Cleverer than me.');
  def('dull', 'zzz', -3, 30, '{hole} is a straight line with a flag on the end.', 'I played {hole} and I have already forgotten it.',
    'A bunker or a bend would wake {hole} up.', 'I nearly nodded off on {hole}. So did the flag.');
  def('tooHard', 'cross', -5, 30, '{hole} is too hard for people like me, which is most people.', '{hole} was built by somebody who hates beginners.',
    'I ran out of numbers on {hole}.', 'I need a map, a lifeboat and an apology after {hole}.');
  def('tooEasy', 'zzz', -3, 40, '{hole} is too easy. I played it with my eyes half shut.', 'No trouble anywhere on {hole}. Where is the drama?',
    '{hole} would not frighten my nan.');

  // The state of the grass
  def('turfGood', 'grass', 3, 45, 'The grass on {hole} is better than my carpet.', 'Smooth green, true roll. The missed putts were all mine.',
    'Whoever mows {hole} deserves a medal, or at least a biscuit.', 'You could play snooker on the green at {hole}.',
    'Beautiful turf. I replaced my divot and said sorry.');
  def('turfBad', 'grass', -4, 32, 'The grass on {hole} is looking tired. So am I, but nobody plays on me.',
    '{hole} could do with a greenkeeper and a drink of water.', 'My putt on {hole} hit three bumps and a weed.',
    'Patchy grass on {hole}. It looks like my uncle’s head.');
  def('turfAwful', 'cross', -8, 32, 'The green at {hole} is mostly mud with ambitions.', '{hole} has less grass than my kitchen.',
    'I have seen better greens on a cheese.', 'Has anyone watered {hole} since the war?');

  def('tined', 'grass', -3, 40, 'The greens are full of little holes. I missed all of them as well.',
    'They have been aerating. My putt visited nine holes and none was mine.',
    'Putting across a crumpet today. I am told it is good for the grass.',
    'The green at {hole} looks like a dartboard. It will be lovely in a fortnight, they say.');
  def('fungus', 'grass', -4, 40, 'There is a fungus on the green at {hole}. I gave it the honour.',
    'The green at {hole} has spots. Somebody should call a doctor.',
    'Something is growing on {hole}, and it is not grass. Do not eat it.');
  def('freshCut', 'grass', 3, 200, 'First out, stripes on the green and nobody’s footprints. This is the life.',
    'The greens have just been cut. It feels rude to walk on them.',
    'Dew on my shoes, a fresh hole and raked bunkers. I shall ruin it presently.', 'They raked the bunkers this morning. I will be the first to visit.');

  // The regulars (regulars.js) have lines of their own
  def('pal', 'heart', 5, 20, '{line}');
  def('palSad', 'cross', -3, 20, '{moan}');

  def('slept', 'heart', 5, 999, 'Slept in the cabin and woke up at a golf course. This is how I wish to live.', 'Breakfast, boots, first tee. It took me four minutes.', 'An owl kept me up. I have forgiven the owl.');

  // Society days
  def('fineFood', 'food', 3, 90, 'That was a very good pie. I had to sit down and think about it.', 'Somebody in that kitchen knows what they are doing.', 'I came for the golf. I would come back for the pudding.');
  def('lunch', 'food', 5, 999, 'Soup, then pie, then a speech about pie.', 'Lunch with everyone at one long table. This is why we come.', 'I sat next to the treasurer. We had the good pudding.');

  // Waiting
  def('onTime', 'happy', 2, 999, 'Booked the {time} and off on time. I may cry.', 'We booked, we came, we teed off. My dentist could learn from this.',
    'Straight on to the tee. I had saved up a moan for nothing.', 'A tee time that means what it says. Whatever next.');
  def('wait', 'clock', -3, 7, 'Still waiting. I have counted my tees twice.', 'The group ahead are reading every putt like a novel.',
    'I have been on this tee so long I should pay rent.', 'We are queueing. At least we are good at it.',
    'If they take any longer I will be a senior member.', 'I could have knitted a head cover by now.');
  def('slowAhead', 'clock', -3, 7, 'The group in front are looking for a ball. I think they are looking for all of them.',
    'They have had more practice swings than I have had birthdays.',
    'The people ahead are on their ninth shot. I am on my ninth sigh.', 'We would play through, but they have spread out across the whole hole.');
  def('waitLong', 'cross', -5, 9, 'This is not golf. This is standing in a field.', 'My knees have started a petition about the waiting.',
    'There are too many of us and not enough holes.', 'I have forgotten which sport this is.',
    'Glaciers have played through quicker than this.');
  def('benchWait', 'rest', 1, 30, 'A bench by the tee. Waiting is not so bad with a seat.', 'Sitting down between shots. This is how golf should be.',
    'Good bench. It has a little plaque to somebody slow.');
  def('waitedOut', 'cross', -8, 60, 'We gave up on {hole}. Life is short.', 'We skipped {hole}. The queue had started to sing.');

  // Needs
  def('peckish', 'food', -2, 26, 'I could eat something. I could eat my scorecard.', 'My stomach made a noise in my backswing.',
    'A snack bar out here would make a fortune out of me.', 'I keep thinking the bunkers are full of sugar.');
  def('starving', 'food', -5, 14, 'I am so hungry I looked at a duck in a new way.', 'No food for miles. Tell my family I loved pies.',
    'I would trade my putter for a sausage roll. I would trade my putter anyway.', 'Is there nowhere to eat on this entire course?');
  def('thirsty', 'drink', -2, 26, 'I could do with a cold drink.', 'My mouth is drier than the starter’s jokes.',
    'Whatever they sell, I will drink it, if they sell it.');
  def('parched', 'drink', -5, 14, 'I am thinking of licking the sprinkler.', 'Water, water in the hazards, and not a drop to buy.',
    'My tongue has gone like a bunker.', 'I would give my best driver for a lemonade.');
  def('needLoo', 'toilet', -2, 26, 'I will need the toilet before long.', 'I should not have had that second tea.', 'Nice to see a toilet about now.');
  def('desperate', 'toilet', -7, 13, 'I need a toilet. There is a bush, but it is staring at me.', 'All I can hear is running water.',
    'I am walking like a penguin and everyone knows why.', 'Eighteen flags on the brochure and not one toilet door.',
    'Every pond on this course is mocking me.');
  def('tired', 'rest', -2, 26, 'My feet would like a word.', 'I could do with a sit down.', 'These hills were flatter on the map.');
  def('worn', 'rest', -4, 16, 'My legs have resigned.', 'If I sit on the grass I will not get up again. Is there no bench?',
    'I am carrying fourteen clubs and using two.', 'My feet have started the walk home without me.');
  def('fed', 'food', 5, 40, 'A sausage roll, eaten standing up, in the sun. Perfect.', 'That pie has added ten yards to my drive.',
    'Crumbs down my shirt and joy in my heart.', 'Good food at {b}. I went back for a second look.', 'I feel like a new man. The old one was hungry.');
  def('watered', 'drink', 4, 40, 'Cold lemonade. I am a human being again.', 'That drink went down better than any putt of mine.',
    'A nice cup of tea. Whatever happens now, I have had that.');
  def('relieved', 'toilet', 5, 40, 'I am a much lighter golfer.', 'Clean toilets. I will be telling people.', 'I can now think about golf again. Pity.');
  def('rested', 'rest', 3, 40, 'A sit down and a look at the trees. Bliss.', 'My feet have forgiven me.', 'I told the bench about my round. It listened well.');
  def('cart', 'drink', 4, 40, 'A drinks cart, out here. I nearly hugged the driver.', 'The drinks cart found me before I had to ask. Marvellous.');

  // Weather
  def('sunny', 'sun', 2, 90, 'Sun on my back and nobody ringing me. Lovely.', 'Days like this make me forgive golf.',
    'Glorious weather. I have run out of excuses.');
  def('hot', 'sun', -3, 40, 'It is too hot. My hat is melting.', 'I am being gently grilled.', 'I saw a mirage of a drinks cart.');
  def('rain', 'rain', -3, 26, 'It is raining into my shoes from above and below.', 'Wet grips, wet socks, wet sandwich.',
    'My scorecard has turned to soup, which is the best thing for it.', 'I paid for a round and got a bath thrown in.');
  def('storm', 'rain', -7, 30, 'I am holding a metal stick in a thunderstorm.', 'If lightning hits me, tell them I was under par.',
    'That thunder was closer than any of my approach shots.');
  def('windy', 'cross', -2, 45, 'The wind took my ball, my hat and my dignity.', 'I aimed at the clubhouse and landed on the green. That is wind for you.',
    'The flag is horizontal. So, nearly, am I.');
  def('cold', 'cross', -3, 45, 'I cannot feel my putter. Or my hands.', 'My ball has frozen to the tee.', 'There is ice on the flag and ice on me.');
  def('fog', 'cross', -2, 60, 'I hit it into the fog. It may have been wonderful.', 'I cannot see the green. I am told there is one.');

  // Shots
  def('splash', 'water', -3, 12, 'That is another ball for the fish.', 'Plop. My least favourite word.',
    'The pond on {hole} now owns more golf balls than the shop.', 'I heard a splash and a frog laughing.', 'My ball has gone to live with the ducks.',
    'It went in so cleanly the judges gave it a nine.');
  def('out', 'ball', -3, 14, 'My ball has left the premises.', 'That one is in the next village.', 'It crossed the fence without looking back.',
    'Somebody’s garden has a new ornament.');
  def('ouch', 'tree', -1, 20, 'Trees are mostly air, they said.', 'I hit the only tree I was not looking at.',
    'The tree came out of nowhere. It has been there eighty years.', 'That oak has a better save rate than most goalkeepers.');
  def('sand', 'sand', -1, 22, 'In the bunker again. I should bring a bucket and spade.', 'I have more sand in my shoes than the beach has.',
    'I can see the green from here, if I jump.', 'Two shots to get out. I was starting to settle in.');
  def('duff', 'sad', -1, 18, 'I moved the ball a good four inches.', 'The divot went further than the ball.',
    'My practice swing was perfect. I should have left it there.', 'I looked up. I always look up.');
  def('drive', 'wow', 2, 30, 'Did you see that drive? Please say somebody saw that.', 'Straight down the middle. I do not know how, so do not ask.',
    'I got hold of that one. My back will tell me about it tomorrow.');
  def('close', 'star', 3, 24, 'That stopped next to the flag, exactly as I shall claim I planned.', 'I hit the green on {hole}. Somebody take a photograph.',
    'A tap in. I have waited months for a tap in.');
  def('longPutt', 'wow', 4, 24, 'That putt went in from another county.', 'It took the slope, thought about it, and fell in. I love golf.',
    'I holed that from miles away. I was aiming at the general area.');
  def('missed', 'sad', -1, 24, 'I missed from close enough to blow it in.', 'The hole moved. I am almost sure the hole moved.',
    'I read that putt perfectly, in the wrong language.');
  def('fore', 'ball', -4, 30, 'A ball just missed my ear. These holes are too close together.', 'Somebody shouted fore. I only had time for one.',
    'A stranger’s ball landed at my feet. We have not been introduced.');

  // Scores
  def('ace', 'trophy', 40, 1, 'A hole in one. I may never stop talking about it.', 'In one. In one. I need to ring everyone I have ever met.',
    'I have had a hole in one, and I am buying a frame for the ball.');
  def('eagle', 'trophy', 16, 1, 'An eagle on {hole}. I may have it engraved on something.', 'Two under on {hole}. I feel nine feet tall.',
    'An eagle, and I have a witness.');
  def('birdie', 'star', 8, 1, 'A birdie on {hole}. Write that down, in pen.', 'Birdie. I knew this swing would come in useful one day.',
    'One under on {hole}. I shall now be unbearable for a week.', 'A birdie. I walked off the green like I do that every time.');
  def('goodHole', 'happy', 4, 14, 'A {n} on {hole}. For me that is practically showing off.', 'I took a {n} on {hole} and I would like it framed.',
    'A {n}. My best hole since the summer I had lessons.', 'I am playing better than I am. Nobody move.');
  def('par', 'ball', 2, 26, 'A par on {hole}. Nobody laughed.', 'Par. Quietly pleased. Outwardly calm.', 'A par on {hole}, just like they do on television.');
  def('badHole', 'sad', -3, 14, 'A {n} on {hole}. We shall say no more about it.', 'I took {n}. I had plans for a lower number.',
    'My card has a {n} on it. It looks like a phone number.', 'I lost count on {hole}. My partner did not.');
  def('awful', 'cross', -5, 14, 'A {n} on {hole}. I would like to speak to whoever invented golf.', '{n} shots. I saw parts of {hole} no one has seen before.',
    'I have aged on {hole}. Physically and otherwise.', 'I took {n}. The flag looked embarrassed for me.');
  def('pickUp', 'sad', -4, 14, 'I picked my ball up on {hole}. We both needed a break.', 'I have retired from {hole} with immediate effect.',
    'I put the ball in my pocket. It seemed kinder.');
  def('record', 'trophy', 12, 1, 'I have the record on {hole}. Me. They will have to spell my name right.',
    'Best score anyone has had on {hole}. I would like a small statue.');

  // Animals and what they leave behind
  def('beast', 'bird', 3, 40, 'I saw a {beast}. It watched me putt and said nothing.', 'A {beast} by the fairway. That was worth the fee on its own.',
    'The {beast} and I had a moment.', 'There is a {beast} over there, and it has better balance than me.');
  def('poo', 'cross', -5, 30, 'I have trodden in something on {hole}. It was not mud.', 'The geese have been on {hole}, and they left a review.',
    'My shoes were white this morning.', 'There is goose mess on the green. I putted round it.');
  def('gopher', 'grass', -4, 30, 'Somebody has dug a hole on {hole}, and it is not the one I am aiming for.', 'I turned my ankle in a gopher hole.',
    'There are more holes in {hole} than advertised.', 'A gopher has been at the fairway. It has no respect.');

  // Getting about
  def('longWalk', 'rest', -4, 40, 'That was a long walk to the next tee. I packed for golf, not a hike.', 'Is the next tee in the same county?',
    'We passed two villages on the way to {hole}.', 'Somebody should build a hole in between. Or a railway.');
  def('nicePath', 'happy', 1, 90, 'A proper path. My shoes are grateful.', 'Good paths here. I have stayed almost clean.');
  def('noPath', 'grass', -2, 90, 'A path to the next tee would be nice. I am wading through a meadow.',
    'I lost a shoe on the way to {hole}. A path would help.');
  def('noWay', 'water', -6, 40, 'There is no dry way to {hole}. We looked.', 'We cannot get to {hole} without swimming, and I have just eaten.',
    'They forgot to build a bridge to {hole}.');
  def('island', 'water', -3, 20, 'My ball is on the far side of the water. I hope it is happy there.',
    'I can see my ball. I cannot reach my ball. That is golf.');
  def('wade', 'water', -8, 40, 'I appear to be wading.', 'I am up to my knees in a water hazard and nobody has said sorry.', 'My socks have become a habitat.');
  def('holeGone', 'cross', -8, 20, 'They have taken the hole away. I was using that.', 'I looked down to putt, and when I looked up there was no hole.',
    'My ball was on a green a moment ago. So was I.');
  def('holeShut', 'cross', -5, 20, '{hole} is shut. I had been looking forward to {hole}.',
    'We were sent past {hole}. Somebody else’s problem now, I suppose.');
  def('shopGone', 'cross', -3, 20, 'It was here a minute ago. I could smell the pies.', 'They pulled it down while I was in the queue.');

  // Extras
  def('warm', 'ball', 3, 200, 'A few practice putts. My hands have stopped shaking.', 'I have warmed up. It would be rude to blame my back now.',
    'I holed everything on the practice green. It will not last.');
  def('bays', 'ball', 3, 200, 'A bucket of balls before the round. I hit two of them well.', 'I found my swing on the range. I hope it follows me to the tee.');
  def('lesson', 'star', 5, 200, 'I had a lesson. It turns out I have been holding the wrong end of the idea.',
    'The teacher said my swing was memorable. I am taking that.', 'After one lesson I can now name what I do wrong.');
  def('taught', 'star', 2, 120, '{pro} moved my thumb half an inch and now the ball goes forwards.',
    'A lesson with {pro}. I have been standing like a deckchair, apparently.', '{pro} only winced once. We are making progress.',
    'I have paid somebody to tell me to look at the ball. It worked.');
  def('legend', 'trophy', 5, 120, 'I had a lesson with {pro}. The actual {pro}. I am never washing this glove.',
    '{pro} said "not bad" to me. I am having it framed.', 'I came for the lesson and stayed for the autograph. {pro} is a legend.');
  def('lessonDear', 'money', -5, 120, 'For that price I expected {pro} to play the round for me.',
    'The lesson was good. The bill was better at going a long way.', 'I worked it out. That was three dollars a wince.');
  def('found', 'money', 4, 60, 'I went in for nothing and came out with {thing}. Just the thing.', 'They had {thing}. I have wanted that since breakfast.',
    'I bought {thing}. It will change my game, or at least my mood.');
  def('newClubs', 'star', 7, 60, 'New clubs. The old ones know what they did.', 'I have bought new clubs, so from now on it is my fault.',
    'My new clubs are so shiny I can see my swing in them. I wish I could not.');
  def('shopDear', 'money', -4, 60, 'How much for {thing}? I thought that was the phone number.',
    'I saw the prices in that shop. My wallet has gone into hiding.',
    'I had {thing} in my hand, and then I read the label.');
  def('shopNothing', 'money', -1, 60, 'Nothing I wanted in the shop. I touched everything twice to be sure.',
    'I had a good look round the shop. The shop had a good look at me. We parted as friends.');
  def('shop', 'money', 3, 200, 'New balls, a glove and trousers you can hear.', 'I bought a hat. The hat will fix my putting.',
    'The shop sold me a towel for my ball. My ball has never been happier.');
  def('buggy', 'happy', 5, 200, 'We have a buggy. This is the best I will drive all day.', 'A buggy. My feet send their thanks.',
    'I am not lazy. I am saving energy for the bunkers.');
  def('trolley', 'happy', 3, 200, 'I have hired a trolley. My back has written me a thank you letter.',
    'Clubs on wheels. Why did I carry these for thirty years?',
    'My trolley has a squeak. It only does it on my backswing.');
  def('heavyBag', 'rest', -3, 60, 'This bag weighs more every hole. I think somebody is adding bricks.',
    'Fourteen clubs on my shoulder and I only hit two of them. I would pay for wheels.',
    'If this club hired out trolleys, my shoulder would sing.');
  def('rangeFun', 'ball', 5, 24, 'I hit the 100 yard sign. I was aiming at the 200.', 'There is something very calming about hitting things.',
    'I have a blister, and I regret nothing.', 'One in ten goes straight. I live for that one.', 'No rules, no walking, no lost balls. Perfect golf.');
  def('noBay', 'clock', -6, 24, 'I came to hit golf balls and watched other people do it.', 'Six bays, and all of them busy. I practised my waiting.');
  def('tryCourse', 'star', 4, 999, 'If I can hit it on the range, how hard can the course be?', 'I am going to try a proper hole. Somebody hold my bucket.');
  def('crazy', 'happy', 6, 24, 'I beat the windmill. The dinosaur beat me.', 'My youngest won and has not stopped mentioning it.',
    'Nobody told me crazy golf had so many arguments in it.', 'The ball went in the windmill and came out in my shoe.',
    'We are going round again. Dad demands a rematch.');
  def('schoolFun', 'star', 6, 24, 'I can hit it now. Not where I want, but I can hit it.', 'The teacher only sighed twice.',
    'I have learned to stand properly. Hitting is next week.');

  def('juniorFun', 'star', 7, 24, 'I hit it further than my dad does.', 'The teacher says I have a good swing. I have not told her I was aiming the other way.', 'When I am ten I am going to win everything.', 'We are allowed to shout. This is the best sport.');
  def('simFun', 'ball', 6, 24, 'I played the best course in the world and then had chips.', 'It is raining out there. In here it is always half past two in June.', 'I broke par. The machine said well done, which is more than my friends do.', 'I lost a ball. In a computer.');
  def('wedding', 'happy', 8, 24, 'I never cry at weddings. There is sand in my eye.', 'The view behind them was so good that I forgot to look at them.', 'I have eaten nine small sandwiches and I am not sorry.', 'Somebody threw the flowers and a golfer caught them.');

  // From the club, with compliments
  def('treatDrink', 'drink', 4, 1, 'A free lemonade, with a small umbrella in it. I feel like royalty.',
    'Somebody just gave me a drink. I did not even have to look sad.',
    'The club bought me a drink. I have forgiven it for the bunker.');
  def('treatBalls', 'ball', 3, 1, 'Three new golf balls, for nothing. I have already chosen which pond gets which.',
    'The club gave me a sleeve of balls. They must have been counting.', 'Free golf balls. I will try to keep one until teatime.');
  def('refund', 'money', 5, 1, 'They gave me my money back. I came to complain and now I have nothing to say.',
    'A refund, with an apology. I may have to be nice about this place.', 'I got my green fee back. That is the best score I have had all day.');
  def('sentHome', 'cross', -30, 1, 'I have been asked to leave. By a golf club. My mother will hear about this.',
    'Thrown out. I had not even reached my good hole yet.', 'I am being sent home, like at school, but with worse shoes.');

  // Going home
  def('dusk', 'zzz', 0, 200, 'The light is going. So am I.', 'Time to head home, before the owls start.',
    'One more hole would have been nice, but I cannot see my feet.');
  def('byeGood', 'heart', 0, 999, 'What a day. I am already planning the next one.', 'I am telling everyone about this place, except the slow players.',
    'Lost four balls and I have never been happier.', 'I came for golf and forgot my troubles. Good course.');
  def('byeFine', 'happy', 0, 999, 'Not bad at all. I would come again.', 'A decent day out. My swing let the side down, not the course.',
    'Home for tea. That was a pleasant sort of struggle.');
  def('byePoor', 'cross', 0, 999, 'I have had better days at the dentist.', 'I will not be hurrying back.', 'If anyone asks, I was at home all day.',
    'I shall be writing a letter. A long one.');
  def('fedUp', 'cross', -2, 999, 'That is enough. I am going home to shout at a hedge.', 'We are leaving early. It seemed the kindest thing for everyone.');
  def('homeClub', 'heart', 3, 999, 'Good to be back at my own club.', 'They know my name here. They also know my handicap, sadly.',
    'My usual tee, my usual slice. Home.');
  def('pint', 'drink', 3, 999, 'A drink on the terrace. The best hole of the day.', 'We replayed every shot over a drink. They all got better.',
    'I am improving my score in the clubhouse, by talking.');

  // all a professional ever thinks about
  const PRO_ONLY = new Set(['ace', 'eagle', 'birdie', 'goodHole', 'par', 'badHole', 'awful', 'record', 'splash', 'out', 'close',
    'longPutt', 'missed', 'drive', 'fore', 'holeGone']);

  /* ---------- feeling something ---------- */
  GT.causes = {};               // today's reasons: key to {n: how often, sum: total change of mood, up, down, line: the last thing said about it}
  GT.on('dayStart', () => { GT.causes = {}; });
  const fill = (line, v) => {
    const s = line.replace(/\{(\w+)\}/g, (m, k) => v && v[k] !== undefined ? v[k] : k === 'hole' ? 'this hole' : k === 'b' ? 'the snack bar' : 'that');
    return s[0].toUpperCase() + s.slice(1);
  };

  // Somebody feels something. d is the change of mood (left out: the usual one for that key). Gives back the thought, or null if they felt the same thing just now.
  GT.feel = function (g, key, d, vars) {
    const t = T[key], now = GT.S.played, here = g.kind !== 'pro' && g.kind !== 'you'; if (!t || !g.thoughts || (!here && !PRO_ONLY.has(key))) return null;
    const felt = g.felt || (g.felt = {}); if (felt[key] !== undefined && now - felt[key] < t.rest) return null; felt[key] = now;
    let by = d === undefined ? t.d : d; if (by < 0) by *= [0.75, 1, 1.2][GT.S.diff] || 1;                      // golfers are more patient on the easy setting
    // the happier you are, the harder it is to cheer you up more
    by *= GT.clamp((by > 0 ? 100 - g.mood : g.mood) / 45, 0.2, 1);
    g.mood = GT.clamp(g.mood + by, 0, 100);
    let k = GT.R.int(0, t.lines.length - 1); if (k === t.last && t.lines.length > 1) k = (k + 1) % t.lines.length; t.last = k;
    const th = { t: fill(t.lines[k], vars), kind: t.kind, tod: GT.S.tod, key, d: by }; g.thoughts.unshift(th);
    if (GT.felt) GT.felt(g, key, by, th.t);
    if (g.thoughts.length > 12) g.thoughts.length = 12;
    if (Math.abs(by) >= 2.5 || GT.R() < 0.45) GT.say(g, t.kind);
    if (!here) return th;       // the club is judged by its guests
    const c = GT.causes[key] || (GT.causes[key] = { n: 0, sum: 0, up: 0, down: 0, line: '' }); c.n++; c.sum += by; if (by > 0) c.up += by; else c.down += by;
    c.line = th.t;
    return th;
  };
  // A thought bubble for a couple of seconds.
  GT.say = (g, kind, secs) => { g.say = { kind, until: GT.S.played + (secs || 2.4) }; };

  GT.moodWords = m => m >= 88 ? 'Over the moon' : m >= 74 ? 'Very happy' : m >= 60 ? 'Happy' : m >= 47 ? 'Content' : m >= 34
    ? 'A bit grumpy' : m >= 20 ? 'Cross' : 'Furious';

  /* ---------- what each part of a visit does to the mood ---------- */
  const cond = (W, h) => { const v = GT.condition ? GT.condition(W, h) : 0.75; return Number.isFinite(v) ? v : 0.75; };
  const name = h => ({ hole: h.name });
  const feels = GT.feels = {};

  // The bill. ratio is the price against what the course is worth.
  feels.price = function (g, ratio) {
    if (ratio < 0.82) GT.feel(g, 'bargain', GT.clamp((1 - ratio) * 16, 2, 8)); else if (ratio < 1.2) { if (GT.R() < 0.5) GT.feel(g, 'fairPrice'); }
    else GT.feel(g, ratio < 1.5 ? 'dear' : 'robbery', -GT.clamp((ratio - 1) * 26, 3, 26));
  };

  // Standing on a tee and looking about.
  feels.tee = function (W, g, h) {
    const r = h.rate, v = name(h), t = GT.teeAt && GT.teeFor(W, h, g); if (t && t !== h.tee && GT.R() < 0.05) GT.feel(g, GT.teeKey(g) === 'front' ? 'frontTee' : 'backTee', 2); if (!r) return;
    if (r.beauty >= 5.8) {
      const s = look(W, h), key = s.bloom > 5 && GT.R() < 0.5 ? 'bloom' : s.water > 8 && GT.R() < 0.5 ? 'waterNice' : s.trees > 14
        && GT.R() < 0.4 ? 'treesNice' : 'view';
      GT.feel(g, key, GT.clamp((r.beauty - 4.6) * 1.6, 2, 6), v);
    }
    else if (r.beauty < 3.7) GT.feel(g, 'ugly', -GT.clamp((4 - r.beauty) * 2.4, 1, 5), v);
  };
  // What can be seen along a hole, counted once each time the course changes.
  const seen = new Map();
  function look(W, h) {
    let s = seen.get(h.id); if (s && s.rev === W.rev) return s; s = { rev: W.rev, bloom: 0, water: 0, trees: 0 };
    for (const p of h.line || []) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = p.x + dx, y = p.y + dy; if (!GT.inside(x, y)) continue; const i = GT.at(x, y); if (W.s[i] === GT.SURF.FLOWERS) s.bloom++;
      if (W.s[i] === GT.SURF.WATER) s.water++; if (W.o[i] && W.o[i] !== GT.OBJ.ROCK) s.trees++;
    }
    s.bloom /= 5; s.water /= 5; s.trees /= 5; seen.set(h.id, s); return s;
  }

  // What this golfer expects to take here: read off the marks for weak, middling and very good players.
  GT.expects = function (h, skill) {
    if (!h.rate) return h.par + (1 - skill) * 2; const a = h.rate.avg;
    return skill < 0.6 ? GT.lerp(a[0], a[1], GT.clamp((skill - 0.15) / 0.45, -0.3, 1)) : GT.lerp(a[1], a[2], GT.clamp((skill - 0.6) / 0.38, 0, 1));
  };
  // Holing out.
  feels.score = function (g, h, n, up) {
    const v = { hole: h.name, n }, to = n - h.par, off = n - GT.expects(h, g.skill);
    if (up) return GT.feel(g, 'pickUp', undefined, v); if (n === 1) return GT.feel(g, 'ace', undefined, v);
    if (to <= -2) return GT.feel(g, 'eagle', undefined, v); if (to === -1) return GT.feel(g, 'birdie', undefined, v);
    if (off <= -0.9) return GT.feel(g, 'goodHole', GT.clamp(-off * 2.6, 2, 7), v); if (off >= 2.3) return GT.feel(g, 'awful', undefined, v);
    if (off >= 1.1) return GT.feel(g, 'badHole', undefined, v);
    if (to === 0) return GT.feel(g, 'par', undefined, v); return null;
  };
  // Walking off, thinking the hole over: was it fun, was it fair, was it well kept?
  // A green with spots, a green full of little holes, or one that was cut this morning: whichever they would notice first.
  const sick = (W, h) => (W.sick || []).some(q => (q.hole === h.id || q.hole === h || (q.hole && q.hole.id === h.id)) && !(q.v < 0.12));
  function greens(W, g, h, v, c) {
    if (sick(W, h)) return GT.feel(g, 'fungus', undefined, v); const sore = GT.healing ? GT.healing(W) : 0;
    if (sore > 0.12) return GT.feel(g, 'tined', -1 - 3 * sore, v);
    if (GT.S.tod < 10.5 && h.setup === GT.S.day && c > 0.6 && GT.R() < 0.4) GT.feel(g, 'freshCut', undefined, v);
  }
  feels.after = function (W, g, h, n) {
    const r = h.rate, v = name(h); if (!r) return; const c = cond(W, h); greens(W, g, h, v, c);
    if (r.tough > 6.5 && g.skill < 0.45 && n >= h.par + 3) GT.feel(g, 'tooHard', undefined, v);
    else if (r.tough < 2 && g.skill > 0.7) GT.feel(g, 'tooEasy', undefined, v);
    else if (r.fun >= 5.3) GT.feel(g, 'funGood', GT.clamp((r.fun - 4.2) * 1.7, 1.5, 7), v);
    else if (r.fun < 4) GT.feel(g, 'dull', -GT.clamp((4.4 - r.fun) * 2.2, 1, 6), v);
    if (c < 0.3) GT.feel(g, 'turfAwful', undefined, v); else if (c < 0.52) GT.feel(g, 'turfBad', -GT.clamp((0.62 - c) * 18, 2, 6), v);
    else if (c > 0.86 && GT.R() < 0.6) GT.feel(g, 'turfGood', undefined, v);
  };
  // The weather, asked about once a hole.
  feels.sky = function (g) {
    const s = GT.sky; if (!s) return; const temp = s.temp === undefined ? 16 : s.temp;
    if (s.kind === 'storm') GT.feel(g, 'storm'); else if (s.kind === 'rain' || s.rain > 0.3) GT.feel(g, 'rain');
    else if (s.kind === 'snow' || s.kind === 'frost' || temp < 2) GT.feel(g, 'cold');
    else if (s.kind === 'fog') GT.feel(g, 'fog'); else if ((s.wind || 0) > 21) GT.feel(g, 'windy'); else if (temp > 30) GT.feel(g, 'hot');
    else if (s.kind === 'sun' && temp > 13 && GT.R() < 0.5) GT.feel(g, 'sunny');
  };
  // Wants that have been left too long.
  const WANTS = [['toilet', 'needLoo', 'desperate'], ['drink', 'thirsty', 'parched'], ['food', 'peckish', 'starving'], ['rest', 'tired', 'worn']];
  feels.needs = function (g, soon) {
    for (const [k, mild, bad] of WANTS) { if (soon && soon.includes(k)) continue; const v = g.need[k]; if (v > 88) { if (GT.feel(g, bad)) return; } else if (v > 68) { if (GT.feel(g, mild)) return; } }
  };
  // Something was bought or used.
  const EASED = { food: 'fed', drink: 'watered', toilet: 'relieved', rest: 'rested' };
  feels.eased = (g, need, b, was) => GT.feel(g, EASED[need], GT.clamp((was - 25) / 12, 1, 6), { b: 'the ' + GT.buildName(b).toLowerCase() });
  feels.bye = g => GT.feel(g, g.mood >= 70 ? 'byeGood' : g.mood >= 45 ? 'byeFine' : 'byePoor', 0);
})();
