import type {
  FacultyMatchInput,
  FacultyMatchResult,
  FacultyMember,
} from '@/data/mockData';

export function matchFacultyProblemsFromList(
  input: FacultyMatchInput,
  facultyList: FacultyMember[]
): FacultyMatchResult[] {
  const normalizedDesc = input.description.toLowerCase();
  const tokens = normalizedDesc
    .split(/[^a-z0-9.+-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const scored = facultyList.map((faculty) => {
    let score = 0;
    const matchedTagSet = new Set<string>();
    const reasons: string[] = [];

    if (faculty.primaryDomains.includes(input.primaryDomain)) {
      score += 48;
      reasons.push(`Core expertise in ${input.primaryDomain}`);
    }

    const secondaryHits = input.secondaryDomains.filter((d) =>
      faculty.primaryDomains.includes(d)
    );
    if (secondaryHits.length > 0) {
      score += secondaryHits.length * 18;
      reasons.push(`Cross-domain fit (${secondaryHits.join(', ')})`);
    }

    faculty.expertiseTags.forEach((tag) => {
      const tagLower = tag.toLowerCase();
      const tagWords = tagLower
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 3);
      const hit = tagWords.some(
        (w) => normalizedDesc.includes(w) || tokens.includes(w)
      );
      if (hit) {
        score += 10;
        matchedTagSet.add(tag);
      }
    });

    const keywordMatches: string[] = [];
    faculty.keywords.forEach((kw) => {
      if (normalizedDesc.includes(kw)) {
        keywordMatches.push(kw);
      }
    });
    if (keywordMatches.length > 0) {
      score += Math.min(keywordMatches.length * 7, 35);
      reasons.push(
        `Matched technical signals: ${keywordMatches.slice(0, 3).join(', ')}`
      );
    }

    if (
      input.stage === 'Hardware Bring-up & Debug' &&
      (faculty.primaryDomains.includes('PCB Design') ||
        faculty.primaryDomains.includes('Embedded Systems') ||
        faculty.primaryDomains.includes('RF / VLSI'))
    ) {
      score += 8;
    } else if (
      input.stage === 'Schematic / Simulation' &&
      (faculty.primaryDomains.includes('PCB Design') ||
        faculty.primaryDomains.includes('RF / VLSI'))
    ) {
      score += 8;
    } else if (
      input.stage === 'Optimization / Testing' &&
      (faculty.primaryDomains.includes('Signal Processing') ||
        faculty.primaryDomains.includes('AI / ML'))
    ) {
      score += 8;
    } else if (input.stage === 'Concept & Architecture') {
      score += 5;
    }

    if (
      matchedTagSet.size === 0 &&
      faculty.primaryDomains.includes(input.primaryDomain)
    ) {
      faculty.expertiseTags.slice(0, 2).forEach((t) => matchedTagSet.add(t));
    }

    const matchPercent = Math.min(98, Math.max(58, Math.round(score)));
    const rationale =
      reasons.length > 0
        ? reasons.join(' · ')
        : `Relevant lab capabilities for ${input.stage.toLowerCase()}`;

    return {
      faculty,
      score,
      matchPercent,
      matchedTags: Array.from(matchedTagSet),
      rationale,
    };
  });

  return scored
    .sort((a, b) => b.score - a.score || b.matchPercent - a.matchPercent)
    .slice(0, 3);
}
