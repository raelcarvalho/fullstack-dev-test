import { SuggestionExperience } from "@/features/suggestions/components/suggestion-experience";

export default function Home() {
  return (
    <main className="min-h-screen px-4 py-10 sm:px-6 sm:py-16">
      <div className="mx-auto max-w-6xl">
        <SuggestionExperience />
      </div>
    </main>
  );
}
