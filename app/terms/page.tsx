import Link from "next/link";

const sections = [
  {
    title: "acceptance",
    paragraphs: [
      "By creating an account or using Chrono Tagger, you agree to these terms. If you do not agree, do not use the service.",
    ],
  },
  {
    title: "accounts",
    paragraphs: [
      "You are responsible for the information you provide and for keeping your credentials secure. You are also responsible for activity that happens under your account.",
      "Do not share your account with others or use another person's account without permission.",
    ],
  },
  {
    title: "use of the service",
    paragraphs: [
      "Use Chrono Tagger only for lawful purposes. Do not attempt to disrupt the service, access data that does not belong to you, or interfere with other users.",
      "You may not reverse engineer, resell, or redistribute the service unless you have written permission.",
    ],
  },
  {
    title: "your content",
    paragraphs: [
      "You keep ownership of the tags, timers, notes, and other content you create. You grant us the limited rights needed to store and display that content so the service can work.",
      "You can delete your content at any time. Some copies may remain in backups for a limited period.",
    ],
  },
  {
    title: "termination",
    paragraphs: [
      "You may stop using the service at any time. We may suspend or close an account that violates these terms or puts the service or other users at risk.",
    ],
  },
  {
    title: "changes",
    paragraphs: [
      "We may update these terms as the service evolves. Continued use after an update means you accept the revised terms.",
    ],
  },
  {
    title: "contact",
    paragraphs: [
      "Questions about these terms can be raised through the project's issue tracker or by contacting the maintainers.",
    ],
  },
];

const Terms = () => {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-24">
      <Link
        href="/auth"
        className="text-xs text-zinc-500 normal-case hover:text-foreground"
      >
        back to login
      </Link>
      <h1 className="mt-6 mb-2 text-2xl uppercase">terms and conditions</h1>
      <p className="mb-10 text-xs text-zinc-500 uppercase">
        last updated: october 2026
      </p>
      <div className="flex flex-col gap-8">
        {sections.map((section) => (
          <section key={section.title} className="flex flex-col gap-2">
            <h2 className="text-sm text-zinc-500 uppercase">{section.title}</h2>
            {section.paragraphs.map((paragraph) => (
              <p
                key={paragraph}
                className="text-sm leading-relaxed text-foreground/80"
              >
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
    </main>
  );
};

export default Terms;
