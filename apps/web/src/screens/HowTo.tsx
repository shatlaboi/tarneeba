import { parseCards } from '@tarneeba/engine';
import { CardFace } from '../components/Card';
import { Page } from '../components/ui';
import { useT, type Lang } from '../lib/i18n';
import { go } from '../state/nav';

interface Section {
  title: string;
  text: string[];
  cards?: { list: string; win: number; note: string };
  table?: [string, string][];
}

const GUIDE: Record<Lang, Section[]> = {
  en: [
    { title: 'The table', text: ['Four players, two teams. Your partner sits opposite you. Everyone gets 13 cards, the ace is highest and the 2 is lowest, and play moves to the right.'] },
    { title: 'Bidding', text: ['The player on the dealer’s right starts. Say how many of the 13 tricks your team will take, from 7 up. Each bid must beat the last one. Once you pass, you are out of the auction for that hand. If all four pass, the cards are dealt again.', 'The highest bidder names the trump suit and plays the first card.'] },
    { title: 'Taking tricks', text: ['Follow the suit that was led if you have it. If you do not, play anything, including a trump.', 'The highest trump wins. With no trump on the table, the highest card of the led suit wins. The winner leads next.'], cards: { list: '9s Ks 3h As', win: 2, note: 'Spades were led and hearts are trump, so the 3 of hearts beats the ace of spades.' } },
    { title: 'Scoring', text: ['Only one side scores in each hand. The first team to reach the target wins the match.'], table: [['Bid made', 'Tricks you took'], ['Bid missed', 'Minus your bid; they score their tricks'], ['All 13 taken (kaboot)', '16'], ['Bid 13 and took 13', '26'], ['Bid 13 and missed', '−16; they score their tricks']] },
    { title: 'Egyptian bidding', text: ['You name the number and the suit together. Bids run from 1 to 7, which stand for 7 to 13 tricks. At the same number, clubs are lowest, then spades, hearts and diamonds.', 'You may bid again after passing. Three passes in a row after a bid end the auction. You can change these house rules when you set up the match.'] },
    { title: 'Playing here', text: ['Tap a card to play it, or drag it to the table. Cards you cannot play are dimmed. Tap the tricks counter to see the last trick.'] },
  ],
  ar: [
    { title: 'الترابيزة', text: ['أربع لاعيبة وفريقين، وشريكك قاعد قدامك. كل واحد بياخد 13 ورقة. الآس أعلى ورقة والـ 2 أقل ورقة، واللعب ماشي على اليمين.'] },
    { title: 'الطلب', text: ['اللي على يمين الموزع بيبدأ. قول فريقك هياخد كام لمّة من الـ 13، من 7 وطالع. كل طلب لازم يكون أعلى من اللي قبله. لو قلت باس تبقى خرجت من الطلب في الدور ده. ولو الأربعة باس، الورق بيتوزع من جديد.', 'صاحب أعلى طلب بيختار الطرنيب وبينزل أول ورقة.'] },
    { title: 'أخد اللمّات', text: ['لازم تلعب من نفس النوع اللي نزل لو معاك. لو مش معاك، العب أي ورقة، حتى لو طرنيب.', 'أعلى طرنيب بياخد اللمّة. لو مفيش طرنيب، أعلى ورقة من النوع اللي نزل هي اللي بتاخد. واللي ياخد اللمّة يبدأ اللي بعدها.'], cards: { list: '9s Ks 3h As', win: 2, note: 'النوع اللي نزل بستوني والطرنيب كوبة، فالـ 3 الكوبة خدت حتى من الآس البستوني.' } },
    { title: 'الحساب', text: ['فريق واحد بس بيزيد في كل دور. أول فريق يوصل للرقم المطلوب يكسب الماتش.'], table: [['جبت طلبك', 'عدد اللمّات اللي خدتها'], ['وقعت في طلبك', 'بيتخصم طلبك، وهما بياخدوا لمّاتهم'], ['خدت الـ 13 (كبوت)', '16'], ['طلبت 13 وخدتهم', '26'], ['طلبت 13 ووقعت', '−16، وهما بياخدوا لمّاتهم']] },
    { title: 'الطلب المصري', text: ['بتقول الرقم والنوع مع بعض. الطلب من 1 لـ 7، يعني من 7 لـ 13 لمّة. لو الرقم متساوي، الترتيب من الأقل: سباتي، بستوني، كوبة، ديناري.', 'تقدر تطلب تاني بعد الباس. الطلب بيقفل بعد تلاتة باس ورا بعض. وتقدر تغيّر قواعد القعدة وإنت بتجهز الماتش.'] },
    { title: 'اللعب هنا', text: ['دوس على الورقة عشان تلعبها أو اسحبها على الترابيزة. الورق اللي مينفعش تلعبه بيبقى غامق. دوس على عدّاد اللمّات عشان تشوف آخر لمّة.'] },
  ],
};

export function HowTo() {
  const { t, lang } = useT();
  return (
    <Page title={t('howTo')} onBack={() => go('home')}>
      <div className="grid gap-8 pb-6">
        {GUIDE[lang].map((s) => (
          <section key={s.title}>
            <h2 className="font-display text-[26px] text-gold-light">{s.title}</h2>
            {s.text.map((p) => <p key={p} className="mt-2 max-w-[62ch] leading-relaxed text-ivory/90">{p}</p>)}
            {s.cards && (
              <figure className="felt mt-4 rounded-2xl p-5">
                <div dir="ltr" className="flex justify-center gap-3">
                  {parseCards(s.cards.list).map((c, i) => <div key={c} className={`w-16 rounded-md ${i === s.cards!.win ? '-translate-y-2 shadow-[0_0_0_3px_#f2d998]' : ''}`}><CardFace card={c} /></div>)}
                </div>
                <figcaption className="mt-4 text-center text-[15px]">{s.cards.note}</figcaption>
              </figure>
            )}
            {s.table && (
              <dl className="mt-3">
                {s.table.map(([a, b]) => <div key={a} className="flex justify-between gap-6 border-t border-white/10 py-3"><dt>{a}</dt><dd className="text-end font-semibold text-gold-light">{b}</dd></div>)}
              </dl>
            )}
          </section>
        ))}
      </div>
    </Page>
  );
}
