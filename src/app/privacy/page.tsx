import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { getCurrentUser } from "@/lib/auth/session";
import { smsConfigured } from "@/lib/chase/senders";
import { clubEmail } from "@/lib/config";
import { backPath } from "@/lib/viewer";
import { analyticsConfig, sentryConfigured } from "@/lib/observability/config";

export const metadata: Metadata = { title: "Privacy notice" };

const UPDATED = "November 2026";

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-subhead font-bold">{title}</h2>
      <div className="flex flex-col gap-2 text-small leading-[23px]">{children}</div>
    </section>
  );
}

function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="flex list-disc flex-col gap-1.5 pl-5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

export default async function PrivacyPage({ searchParams }: PageProps<"/privacy">) {
  const email = clubEmail();
  // Listed only when they're switched on, so the notice stays true either way.
  const sentry = sentryConfigured();
  const analytics = analyticsConfig();
  const sms = smsConfigured();
  // Back to the player screen (which links here, with the child that was showing in `from`) when signed in, otherwise
  // to sign in. `from` is only ever a path inside the app (backPath), never another site.
  const back = (await getCurrentUser()) ? backPath((await searchParams).from, "/player") : "/sign-in";
  const contact = email ? (
    <>
      email{" "}
      <a href={`mailto:${email}`} className="font-bold text-grass-text underline">
        {email}
      </a>{" "}
      or speak to any coach
    </>
  ) : (
    "speak to any coach or club admin at training"
  );

  return (
    <AuthShell title="Privacy notice" back={back} intro={`How The Deen Squad Football Academy uses your family's information. Last updated ${UPDATED}.`}>
      <div className="flex flex-col gap-6 rounded-app bg-paper p-4 shadow-card">
        <Part title="Who we are">
          <p>
            The Deen Squad Football Academy (&ldquo;the club&rdquo;, &ldquo;we&rdquo;) runs football training and matches for children. We decide how
            your information is used, so under UK data protection law we are the &ldquo;controller&rdquo;. To ask anything about your information, {contact}.
          </p>
        </Part>

        <Part title="What we collect">
          <p>About you, the parent or carer:</p>
          <List
            items={[
              "your name, email address and phone number",
              "which children you look after and your relationship to them",
              "whether you have read club news, your quick answers to club messages (such as Yes or No for your child), and the date you signed the club contract",
              "which club posts have been on your screen, and the days you opened the app and how many times, so the club can tell whether its posts reach parents (the club's staff see these; how long the app is open is only ever added up for the whole club, never against your name)",
              "messages between you and the club in the app (who wrote each one and when)",
              "if you say your child isn't coming to a session and choose to tell the coaches why, what you wrote: it's sent to them as a message and shown to the coaches on that session's register, so only write what you're happy for them to know",
              "if you ask us to delete your account, the date you asked",
              "your own entry code for the sports hub, if you add it on the attendance QR code screen: only you can see it (not the club or the coaches); it's kept until you remove it, and a copy stays on your phone for when there's no signal",
            ]}
          />
          <p>About your child:</p>
          <List
            items={[
              "name, date of birth, group, shirt number and position",
              "whether they are coming to each session, and when they were checked in at the gate",
              "your answer about club photos",
              "a photo of your child, if you add one and have said yes to photos: seen only by the club's coaches and admins (on the register, to learn names), never by other parents; stored small, without its location or camera details; deleted when you remove it or turn photo consent off (nightly backups keep it for up to 30 days)",
              "emergency contacts you give us (please check they are happy for you to share their details)",
              "points, stars, badges and notes from the coaches",
              "ratings from the coaches after sessions (technique, game understanding, physical, attitude and effort, and teamwork, each from 1 to 5) and the progress reports they write about your child",
              "kit they have ordered from the club shop",
              "if you pay for each session, the session fees taken at the gate (the date and amount; card payments go through the club's card machine, and the app never sees card details)",
              "a record of any accident or incident at the club (what happened and what the coaches did), written by the coach: you are sent it in the app straight away, and the club's coaches and admins can see it",
              "for away trips, your yes or no, the mobile number you give for the day and any note for the coaches: the club's coaches and admins can see it",
              "wellbeing check-ins, if you choose to send one (how your child is finding football, and any note): given with your consent each time, seen only by you and the club's admins, never coaches or other parents, and never put in an email",
            ]}
          />
          <p>
            <b>Trial sessions.</b> If you book a trial on the club&apos;s booking page before joining, we keep your name, email and mobile, and your child&apos;s
            name, date of birth and group, so the coaches know to expect your child and can contact you. We email you the details, and one email with a link to
            join the club after the trial, unless you tick the box on the booking form to say you don&apos;t want it. The club&apos;s coaches and admins can see it. We remove these details 6 months after the trial.
          </p>
          <p>
            When you use the app we also keep a record of when you signed in and the device&apos;s internet address, to keep accounts secure. If you turn on
            notifications, we store the address your phone gives us to send them.
          </p>
          <p>
            If you add the club&apos;s sessions to your calendar (from the Sessions screen), we keep a scrambled copy of your private calendar link, not the
            link itself. Your calendar app (or a calendar service you choose, such as Google Calendar) then fetches your children&apos;s sessions (with their first names) from the app every few hours. Anyone you give
            the link to can see them too, so keep it to yourself; resetting it stops the old link working.
          </p>
          <p>
            <b>Medical and additional needs (optional).</b> On your child&apos;s details you can tell the club about conditions or needs (for example
            ADHD, autism or asthma), allergies, medication and how the coaches can help, so they can look after your child and know how best to work with
            them. This is health information, so we only keep it with your explicit consent: you tick a box agreeing to it each time you save. Only you
            (and your child&apos;s other parents in the app), the coaches of your child&apos;s group and the club&apos;s admins can see it. Other parents
            never see it, it isn&apos;t shown on the register list at the gate (the coach taps to read it), and it never goes into club news, emails,
            spreadsheets or the writing help (Anthropic). You can change it or remove it at any time; removing it deletes it straight away (nightly
            backups keep a copy for up to 30 days). Otherwise we keep it until you remove it or your child leaves the club. Tell a coach in person
            about anything urgent on the day.
          </p>
        </Part>

        <Part title="Why we use it">
          <List
            items={[
              <>
                <b>To run the club and your child&apos;s place in it</b> (registration, sessions, the register, the contract, kit orders): this is needed for
                the agreement between your family and the club.
              </>,
              <>
                <b>To keep children safe</b> (knowing who is at training, who to call in an emergency): our legitimate interest, and our safeguarding duties.
              </>,
              <>
                <b>To keep in touch</b> (club news, reminders to read important messages and to say whether your child is coming, session plans, and telling you when your child is checked in at a session, given a star, points or a badge, or chosen as Player of the week): our legitimate interest in running the club well.
              </>,
              <>
                <b>Medical and additional needs</b>: only with your explicit consent, to look after your child (UK GDPR Article 9(2)(a)). You can
                withdraw it at any time by removing the information.
              </>,
              <>
                <b>Photos</b>: only with your consent, which you can change at any time on your child&apos;s To-do list. Saying yes covers photos shared
                with parents, in the app and on the club&apos;s social media.
              </>,
            ]}
          />
          <p>We never sell your information or use it for advertising.</p>
        </Part>

        <Part title="Who can see it">
          <List
            items={[
              "Club admins can see every family. Coaches see the children in the groups they coach.",
              "Other parents never see your details. They only see how many children in a group are coming to a session, not who.",
              "Your child's other parents or carers in the app (added by the club, or by you or them from Family → Settings, with their own email and sign-in) see what you see about that child, and your name and answers. Adding someone sends them a sign-in link, and the club is told. To take someone off, ask the club.",
              "Messages in the app between you and the club are shown as one chat for your family. Each message is about one of your children, and that child's parents and carers can read it, as can the coach it was sent to, the coaches of any of your children and the club's admins (so no conversation with a family is ever hidden from the club). Other families never see them. Messages can't be edited or deleted: they are kept as club records.",
              "Photos and videos the club's staff add to club news, session details, a What's on event or a message are seen only by the people who can read that news, session, event or message: for news and sessions, the families it is for; for a What's on event, anyone signed in to the app while the event is shown; for a message, that child's parents and the club's staff. Staff post only children whose parents have said yes to photos. Location and camera details are removed from every photo and video before it is stored, in a private storage bucket with Railway. Parents can't add photos or videos to messages.",
              "Ratings and progress reports are written by the club's coaches and admins. Staff can see them; you see your own child's in the app once the club turns this on, and only reports the coach has published. Other parents never see them, and you never see other children's.",
            ]}
          />
          <p>We use a few trusted companies to run the app. They handle information only on our instructions:</p>
          <List
            items={[
              <>
                <b>Railway</b> hosts the app and its database.
              </>,
              <>
                <b>Resend</b> sends the app&apos;s emails, such as sign-in codes and reminders. An email telling you about a new message from the club
                says who wrote and about which child, never the message itself.
              </>,
              <>
                <b>Anthropic</b> (Claude) helps coaches tidy up text they write, such as session plans and notes, and can draft a progress report
                from your child&apos;s first name, ratings, attendance, points and the coaches&apos; notes. Coaches are asked not to include
                children&apos;s surnames, and nothing is sent to parents without a coach checking it. The club&apos;s admins can also ask an
                assistant built on Claude about the club, which looks up what the app holds (such as names, contact details, payments, attendance
                and sessions) to answer; it never sees medical needs, wellbeing check-ins or sports hub codes, and changes nothing unless an admin
                confirms it.
              </>,
              <>
                <b>SumUp</b> takes card payments in the club shop. Your card details go to SumUp, never to the club or the app.
              </>,
              <>
                <b>Our sponsors</b>: their names and logos are shown in the app and on the sign-up page, and the sponsors page links to their own
                websites and social pages. The app keeps a running total of how many times each sponsor was shown and how many times its link was tapped, which the club may pass on to
                that sponsor; the totals don&apos;t record who saw or tapped. The app tells a sponsor nothing about you; what you do on their site is between you and them.
              </>,
              <>
                <b>YouTube</b> (Google): coaches can add a YouTube video to a session plan or practice sheet. The app shows its picture, which comes from
                YouTube; the video itself loads from YouTube only if you tap to play it, in YouTube&apos;s privacy-enhanced mode, under Google&apos;s own
                privacy notice.
              </>,
              <>
                <b>Apple, Google and your browser&apos;s notification service</b> deliver notifications if you turn them on. A notification about a
                new message from the club says who it&apos;s from and which child, never the message itself.
              </>,
              ...(sms
                ? [
                    <>
                      <b>Twilio</b> sends text messages to your phone number when you haven&apos;t read an important club message after two days.
                    </>,
                  ]
                : []),
              <>
                <b>WhatsApp</b> (owned by Meta): a coach or club admin may message you on WhatsApp, for example to ask you to read an important club
                message. The app opens WhatsApp with your phone number, and the message then goes through WhatsApp, under its own privacy notice.
              </>,
              ...(sentry
                ? [
                    <>
                      <b>Sentry</b> receives a report when something goes wrong in the app, so we can fix it. A report says which screen it was, what
                      went wrong and the type of phone or browser, with a random number standing for your account. It never includes your name, email
                      address or your child&apos;s details.
                    </>,
                  ]
                : []),
              ...(analytics
                ? [
                    <>
                      <b>{analytics.provider === "plausible" ? "Plausible" : "Umami"}</b> counts how often each screen is opened, so we can see what is
                      useful. The counts are anonymous: no cookies, nothing saved on your phone, and no names or email addresses. If your browser asks
                      sites not to track you, nothing is counted.
                    </>,
                  ]
                : []),
            ]}
          />
          <p>
            Monthly fees are taken through <b>TeamFeePay</b>, which you sign up to separately; TeamFeePay has its own privacy notice. We may also share
            information when the law requires it, for example with safeguarding authorities, or with the Football Association or a league when your child
            plays in a match or tournament.
          </p>
        </Part>

        <Part title="Where it is stored">
          <p>
            The app&apos;s database and some of the companies above are based in the United States. Where your information is handled outside the UK, we rely
            on the protections UK law requires for international transfers, such as the UK&apos;s data bridge with the US or standard contract terms.
          </p>
          <p>
            Every night we make a backup copy of the database, so nothing is lost if something goes wrong. The copies are kept for 30 days in a private
            storage area run by Railway in the EU (Amsterdam), then deleted.
          </p>
        </Part>

        <Part title="How long we keep it">
          <List
            items={[
              "While your child is at the club, we keep their record.",
              "When they leave, we delete their record and your account within 12 months, unless you ask us to do it sooner.",
              "We may keep attendance and safeguarding records for longer where the law or our safeguarding duties require it.",
              "Ratings and progress reports are kept for the season they were written in and one more year.",
              "Shop orders and payment records (including session fees paid at the gate) are kept for 6 years for accounting.",
              "Accident and incident records are kept as safeguarding records: at least while your child is at the club, and longer where the law or our safeguarding duties require it.",
              "Trial bookings: names and contact details are removed 6 months after the trial.",
              "Photos and videos on club news, sessions and messages are kept while that news, session or message is; when it is deleted, they are deleted within a day.",
              "Messages with the club are kept as club records while your child is at the club, and deleted with their record when they leave, unless our safeguarding duties mean we must keep them longer.",
              "Sign-in codes expire after 15 minutes and old sign-in records are deleted after 30 days.",
              "The days you opened the app are deleted after a year.",
            ]}
          />
        </Part>

        <Part title="Your rights">
          <p>You can ask us to:</p>
          <List
            items={[
              "see the information we hold about you or your child",
              "correct anything that is wrong (you can change your own name and mobile, your children's names and dates of birth, contacts, photo consent and medical and additional needs yourself in the app, on the Family screen and its Settings)",
              "delete information we no longer need",
              "stop or limit how we use it, or object to how we use it",
              "give you a copy to take elsewhere",
            ]}
          />
          <p>
            You can do two of these yourself in the app: on the Family screen, open Settings and, under <b>Your data</b>, download a copy of what the
            app holds about you and your children, or ask us to delete your account. The copy includes the record of your sign-ins, the reminders
            sent to you and whether notifications are on, as well as your children&apos;s records.
          </p>
          <p>To use any of these rights, {contact}. We will reply within one month.</p>
          <p>
            <b>Complaints.</b> If you are unhappy with how we have used your information, {contact}.
            We will let you know we have your complaint within 30 days, look into it without delay, and tell you what we found and what we have done.
            You can also complain to the
            Information Commissioner&apos;s Office (ICO) at{" "}
            <a href="https://ico.org.uk/make-a-complaint/" target="_blank" rel="noopener noreferrer" className="font-bold text-grass-text underline">
              ico.org.uk
            </a>{" "}
            or on 0303 123 1113.
          </p>
        </Part>

        <Part title="Changes to this notice">
          <p>If we change how we use your information, we will update this page and tell you in the app.</p>
        </Part>
      </div>
    </AuthShell>
  );
}
