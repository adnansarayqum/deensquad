import { SetUpMoment } from "@/components/SetUpMoment";
import type { Metadata } from "next";
import Link from "next/link";
import { Camera, Check, ChevronRight, CreditCard, FileSignature, HeartPulse, IdCard, Phone, QrCode } from "lucide-react";
import { TITLE, AppHeader, Card, Eyebrow, Progress } from "@/components/ui";
import { getChecklistPage } from "@/lib/parent/load";
import { countSteps, type ChecklistItemView } from "@/lib/parent/views";

export const metadata: Metadata = { title: "To-do" };

/** The order a new parent meets the steps: the contract, someone to call, photos, then payments. */
const STEP_ORDER: Record<ChecklistItemView["id"], number> = {
  agreement: 0,
  "emergency-contacts": 1,
  "photo-consent": 2,
  "payment-plan": 3,
  registered: 4,
  medical: 5,
  "hub-code": 6,
};

const icons: Record<ChecklistItemView["icon"], typeof Camera> = {
  card: CreditCard,
  camera: Camera,
  phone: Phone,
  id: IdCard,
  contract: FileSignature,
  medical: HeartPulse,
  qr: QrCode,
};

export default async function ChecklistPage() {
  const { family, groups, familyItems, done, total } = await getChecklistPage();
  const single = groups.length === 1 ? groups[0] : null;
  const remaining = total - done;
  const who = single ? single.child.firstName : "everyone";
  // One child: the family's steps (contract, payments) sit in that child's list. Several: they come first, once.
  // Optional lines (medical needs, the sports hub code) are gathered at the end under their own heading.
  const required = (items: ChecklistItemView[]) => items.filter((i) => !i.optional).sort((a, b) => STEP_ORDER[a.id] - STEP_ORDER[b.id]);
  const sections = single
    ? [{ key: single.child.id, label: `${single.child.firstName}'s to-do`, heading: null, items: required([...familyItems, ...single.items]) }]
    : [
        ...(familyItems.length ? [{ key: "family", label: "Whole family", heading: "Whole family", items: required(familyItems) }] : []),
        ...groups.map(({ child, items }) => ({ key: child.id, label: `${child.firstName}'s to-do`, heading: child.firstName, items: required(items) })),
      ];
  const optionalItems = [...familyItems, ...groups.flatMap((g) => g.items)].filter((i) => i.optional);

  return (
    <>
      <AppHeader>
        {/* Named like its tab, and kept clear of the QR codes and Messages buttons in the top corner. */}
        <h1 className={`pr-36 max-[374px]:pr-28 ${TITLE}`}>
          {single ? `${single.child.firstName}'s to-do` : "To-do"}
        </h1>
        {total > 0 ? (
          <>
            <div className="flex items-center gap-3">
              <Progress value={done} max={total} label={`${done} of ${total} steps done`} />
              <span className="text-small font-bold text-ink-muted tabular-nums">
                {done} / {total}
              </span>
            </div>
            <SetUpMoment done={remaining === 0}>
              <p className="text-small font-bold text-ink">All done. {single ? `${who} is` : "Everyone is"} fully set up.</p>
            </SetUpMoment>
          </>
        ) : null}
      </AppHeader>

      <main className="flex flex-col gap-2.5 px-4 pt-4 pb-4">
        {family.children.length === 0 ? (
          <Card className="p-4 text-small leading-[22px]">No players are linked to your email yet. Ask the club to add your child.</Card>
        ) : null}

        {sections.map(({ key, label, heading, items }) => {
          const todo = items.filter((i) => !i.done);
          const finished = items.filter((i) => i.done);
          // Counted like the progress bar (the contract counts each child).
          const steps = countSteps(items);
          const doneRows = finished.map((item) => <DoneRow key={item.id} item={item} />);
          // A child with nothing left folds to one line, so the screen shows what still needs doing.
          if (heading && todo.length === 0) {
            return (
              <details key={key} aria-label={label} className="group mt-2 rounded-app bg-paper shadow-card">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2 [&::-webkit-details-marker]:hidden">
                  <span className="text-subhead font-bold">{heading}</span>
                  <span className="flex items-center gap-1.5 text-small font-bold text-grass-text tabular-nums">
                    <Check aria-hidden size={16} strokeWidth={3} />
                    {steps.done} of {steps.total} done
                    <ChevronRight aria-hidden size={20} className="text-ink-muted transition-transform group-open:rotate-90" />
                  </span>
                </summary>
                <div className="flex flex-col gap-2.5 px-2 pb-2">{doneRows}</div>
              </details>
            );
          }
          return (
            <section key={key} aria-label={label} className="flex flex-col gap-2.5">
              {heading ? (
                <h2 className="mt-2 flex items-baseline justify-between text-heading font-bold">
                  {heading}
                  <span className="text-small font-bold text-ink-muted tabular-nums">
                    {steps.done} of {steps.total} done
                  </span>
                </h2>
              ) : null}
              {todo.length > 0 ? (
                <>
                  {single ? <Eyebrow>Still to do</Eyebrow> : null}
                  {todo.map((item) => (item.parts ? <PartsRow key={item.id} item={item} /> : <TodoRow key={item.id} item={item} />))}
                </>
              ) : null}
              {single && finished.length > 0 ? <Eyebrow className="mt-2">Done</Eyebrow> : null}
              {doneRows}
            </section>
          );
        })}

        {optionalItems.length > 0 ? (
          // Never "to do": neutral rows, apart from the steps, and not counted in the progress.
          <section aria-labelledby="optional" className="mt-3 flex flex-col gap-2.5">
            <Eyebrow>
              <span id="optional">Optional</span>
            </Eyebrow>
            {optionalItems.map((item) => (
              <OptionalRow key={`${item.id}:${item.href}`} item={item} />
            ))}
          </section>
        ) : null}
      </main>
    </>
  );
}

function DoneRow({ item }: { item: ChecklistItemView }) {
  const row = (
    <>
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-grass text-on-grass">
        <Check aria-hidden size={20} strokeWidth={3} />
      </span>
      <span className="flex flex-col">
        <span className="text-small font-bold">{item.title}</span>
        <span className="text-meta text-ink-muted">{item.detail}</span>
      </span>
    </>
  );
  const cls = "flex items-center gap-3.5 rounded-app bg-grass-tint px-3.5 py-2";
  // Finished steps a parent can still change (contacts, consent, one child's contract) stay tappable.
  return item.href && item.id !== "payment-plan" && !item.parts ? (
    <Link href={item.href} className={cls}>
      {row}
    </Link>
  ) : (
    <div className={cls}>{row}</div>
  );
}

function TodoRow({ item }: { item: ChecklistItemView }) {
  const Icon = icons[item.icon];
  return (
    <Link
      href={item.href ?? "/checklist"}
      className="flex items-center gap-3.5 rounded-app bg-paper shadow-card p-3.5 transition-transform active:scale-[0.99]"
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-web bg-orange-tint text-kit-orange">
        <Icon aria-hidden size={24} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body font-bold">{item.title}</span>
        <span className="text-small text-ink-muted">{item.detail}</span>
        {item.note ? <span className="text-small font-bold">{item.note}</span> : null}
      </span>
      <span className="rounded-web bg-grass px-3 py-2 text-small font-bold text-on-grass">{item.actionLabel}</span>
    </Link>
  );
}

/** A line the parent may fill in or leave: neutral, not kit-orange (it isn't an action the club is waiting for). */
function OptionalRow({ item }: { item: ChecklistItemView }) {
  const Icon = icons[item.icon];
  return (
    <Link href={item.href ?? "/checklist"} className="flex min-h-12 items-center gap-3.5 rounded-app bg-paper shadow-card px-3.5 py-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-web bg-cream text-ink-muted">
        <Icon aria-hidden size={24} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-small font-bold">{item.title}</span>
        <span className="text-meta text-ink-muted">{item.detail}</span>
      </span>
      <span className="text-small font-bold text-grass-text">{item.actionLabel}</span>
      <ChevronRight aria-hidden size={20} className="shrink-0 text-ink-muted" />
    </Link>
  );
}

/** A family step done child by child (the club contract): one row, with each child's state and a link for those still to do. */
function PartsRow({ item }: { item: ChecklistItemView }) {
  const Icon = icons[item.icon];
  return (
    <div className="flex flex-col gap-3 rounded-app bg-paper shadow-card p-3.5">
      <div className="flex items-center gap-3.5">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-web bg-orange-tint text-kit-orange">
          <Icon aria-hidden size={24} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-body font-bold">{item.title}</span>
          <span className="text-small text-ink-muted">{item.detail}</span>
        </span>
      </div>
      <ul className="flex flex-col gap-2">
        {item.parts!.map((p) =>
          p.done ? (
            <li key={p.childId} className="flex min-h-12 items-center gap-3 rounded-web bg-grass-tint px-3">
              <Check aria-hidden size={20} strokeWidth={3} className="text-grass-text" />
              <span className="flex-1 text-small font-bold">{p.name}</span>
              <span className="text-small font-bold text-grass-text">Signed</span>
            </li>
          ) : (
            <li key={p.childId}>
              <Link href={p.href} className="flex min-h-12 items-center gap-3 rounded-web border border-line px-3">
                <span className="flex-1 text-small font-bold">
                  {item.actionLabel} with {p.name}
                </span>
                <span className="text-small font-bold text-kit-orange">To sign</span>
                <ChevronRight aria-hidden size={20} className="text-ink-muted" />
              </Link>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
