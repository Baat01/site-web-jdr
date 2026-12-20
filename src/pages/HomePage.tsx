import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Crown,
  Eye,
  Image,
  KeyRound,
  Network,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { OrvWindow } from '../components/orv/OrvWindow';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchChronicleBooks,
  fetchCodexEntries,
  fetchEntityRelations,
  fetchNpcs,
  fetchOrganizations,
  fetchStudents,
  fetchTop10Powers,
  fetchTournaments,
} from '../data/dataService';

export function HomePage() {
  const { role, isAdmin, isAuthenticated, isPreviewMode, profile, effectiveUserId } = useAuth();
  const currentUserId = effectiveUserId ?? profile?.id ?? null;
  const [counts, setCounts] = useState({
    studentsTotal: 0,
    studentsTop100: 0,
    powersRevealed: 0,
    codexCount: 0,
    npcsCount: 0,
    orgsCount: 0,
    relationsCount: 0,
    tournamentsCount: 0,
    chroniclesCount: 0,
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchStudents(),
      fetchTop10Powers(),
      fetchCodexEntries(role, currentUserId),
      fetchNpcs(isAdmin, currentUserId),
      fetchOrganizations(isAdmin, currentUserId),
      fetchEntityRelations(isAdmin, currentUserId),
      fetchTournaments(isAdmin),
      fetchChronicleBooks(isAdmin, currentUserId, isAuthenticated).catch(() => []),
    ])
      .then(([students, powers, codex, npcs, orgs, rels, tournaments, chronicles]) => {
        if (!active) return;
        setCounts({
          studentsTotal: students.length,
          studentsTop100: students.filter((s) => s.rank !== null && s.rank <= 100).length,
          powersRevealed: powers.filter((p) => p.is_revealed).length,
          codexCount: codex.length,
          npcsCount: npcs.length,
          orgsCount: orgs.length,
          relationsCount: rels.length,
          tournamentsCount: tournaments.length,
          chroniclesCount: chronicles.length,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [role, isAdmin, isAuthenticated, currentUserId]);

  return (
    <div className="space-y-6">
      <OrvWindow title="Notification Système" subtitle="Canal Star Stream actif">
        <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr] lg:items-center">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-orv-cyan/40 bg-orv-cyan/10 px-3 py-1 font-mono text-xs text-cyan-200">
              <Sparkles className="h-3.5 w-3.5 text-orv-cyan" />
              Académie Shining Diamond · Stèle Continentale · Constellation
            </div>
            <h1 className="font-display text-3xl font-bold uppercase tracking-wider text-white sm:text-4xl">
              Archives du Scénario <span className="text-orv-cyan">//</span> Codex JDR
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Consultez le classement officiel de l’Académie, observez les figures gravées sur la
              Stèle des 10 Grandes Puissances, explorez le réseau de relations des PNJ et consignez
              vos renseignements dans le Bingo Book.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/ranking" className="orv-btn-primary">
                <Trophy className="h-4 w-4" />
                Classement École
              </Link>
              <Link to="/stele" className="orv-btn-ghost">
                <Crown className="h-4 w-4 text-amber-300" />
                Stèle Top 10
              </Link>
              <Link to="/glossary" className="orv-btn-ghost">
                <Network className="h-4 w-4 text-emerald-300" />
                Glossaire & Relations
              </Link>
              <Link to="/portraits" className="orv-btn-ghost">
                <Image className="h-4 w-4 text-cyan-300" />
                Portraits
              </Link>
              <Link to="/tournaments" className="orv-btn-ghost">
                <Swords className="h-4 w-4 text-sky-300" />
                Tournois
              </Link>
              <Link to="/chroniques" className="orv-btn-ghost">
                <BookOpen className="h-4 w-4 text-cyan-300" />
                Chroniques
              </Link>
              <Link to="/character-sheet" className="orv-btn-ghost">
                <ScrollText className="h-4 w-4 text-violet-300" />
                Fiche Perso
              </Link>
              {isAdmin && (
                <Link to="/admin" className="orv-btn-ghost border-amber-400/40 text-amber-200">
                  <KeyRound className="h-4 w-4 text-amber-300" />
                  Console MJ
                </Link>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-sky-400/25 bg-[#040a1a]/80 p-3.5">
              <div className="font-mono text-[11px] uppercase text-slate-400">Élèves Top 100</div>
              <div className="mt-1 font-display text-2xl font-bold text-orv-cyan">
                {counts.studentsTop100}
                <span className="ml-1 text-sm font-normal text-slate-400">/ {counts.studentsTotal}</span>
              </div>
            </div>
            <div className="rounded-lg border border-amber-400/25 bg-[#040a1a]/80 p-3.5">
              <div className="font-mono text-[11px] uppercase text-slate-400">Stèle révélée</div>
              <div className="mt-1 font-display text-2xl font-bold text-amber-300">
                {counts.powersRevealed}
                <span className="ml-1 text-sm font-normal text-slate-400">/ 10</span>
              </div>
            </div>
            <div className="rounded-lg border border-emerald-400/25 bg-[#040a1a]/80 p-3.5">
              <div className="font-mono text-[11px] uppercase text-slate-400">Glossaire</div>
              <div className="mt-1 font-display text-2xl font-bold text-emerald-300">
                {counts.npcsCount}
                <span className="ml-1.5 text-xs font-normal text-slate-400">
                  PNJ · {counts.orgsCount} org · {counts.relationsCount} liens
                </span>
              </div>
            </div>
            <div className="rounded-lg border border-sky-400/25 bg-[#040a1a]/80 p-3.5">
              <div className="font-mono text-[11px] uppercase text-slate-400">Accès actuel</div>
              <div className="mt-1 flex items-center gap-1.5 font-display text-lg font-bold text-white">
                {isAdmin ? (
                  <>
                    <Shield className="h-4 w-4 text-amber-300" />
                    <span className="text-amber-200">MJ</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-4 w-4 text-sky-300" />
                    <span>{role === 'GUEST' ? 'Visiteur' : 'Joueur'}</span>
                  </>
                )}
              </div>
              {isPreviewMode && (
                <div className="mt-0.5 font-mono text-[10px] text-amber-300/80">Aperçu local</div>
              )}
            </div>
          </div>
        </div>
      </OrvWindow>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        <Link to="/ranking" className="group block">
          <OrvWindow
            title="Module 01"
            subtitle="Shining Diamond"
            className="h-full transition duration-200 group-hover:-translate-y-0.5 group-hover:border-orv-cyan/70"
          >
            <div className="flex h-full flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 text-orv-cyan">
                  <Trophy className="h-5 w-5" />
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white">
                    Classement École
                  </h2>
                </div>
                <p className="text-sm text-slate-300">
                  Parcourez le Top 1–100, notez les divinités découvertes en jeu et enrichissez les
                  fiches élèves.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-orv-cyan group-hover:gap-2.5">
                Ouvrir <ArrowRight className="h-4 w-4 transition-all" />
              </span>
            </div>
          </OrvWindow>
        </Link>

        <Link to="/stele" className="group block">
          <OrvWindow
            title="Module 02"
            subtitle="Top 10 Continental"
            variant="gold"
            className="h-full transition duration-200 group-hover:-translate-y-0.5 group-hover:border-amber-400/75"
          >
            <div className="flex h-full flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 text-amber-300">
                  <Crown className="h-5 w-5" />
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white">
                    Stèle Top 10
                  </h2>
                </div>
                <p className="text-sm text-slate-300">
                  Explorez la stèle gravée et ses emblèmes néon avec révélation en temps réel par le
                  MJ.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-amber-300 group-hover:gap-2.5">
                Contempler <ArrowRight className="h-4 w-4 transition-all" />
              </span>
            </div>
          </OrvWindow>
        </Link>

        <Link to="/codex" className="group block">
          <OrvWindow
            title="Module 03"
            subtitle="Renseignements"
            className="h-full transition duration-200 group-hover:-translate-y-0.5 group-hover:border-orv-cyan/70"
          >
            <div className="flex h-full flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 text-sky-300">
                  <BookOpen className="h-5 w-5" />
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white">
                    Bingo Book
                  </h2>
                </div>
                <p className="text-sm text-slate-300">
                  Consultez les fiches partagées du groupe et débloquez l’édition via un token
                  d’accès du MJ.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-sky-300 group-hover:gap-2.5">
                Consulter ({counts.codexCount}) <ArrowRight className="h-4 w-4 transition-all" />
              </span>
            </div>
          </OrvWindow>
        </Link>

        <Link to="/glossary" className="group block">
          <OrvWindow
            title="Module 04"
            subtitle="Constellation"
            className="h-full transition duration-200 group-hover:-translate-y-0.5 group-hover:border-emerald-400/70"
          >
            <div className="flex h-full flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 text-emerald-300">
                  <Network className="h-5 w-5" />
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white">
                    Glossaire & Liens
                  </h2>
                </div>
                <p className="text-sm text-slate-300">
                  Découvrez les PNJ révélés et naviguez dans le graphe interactif des alliances,
                  rivalités et lignées.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-emerald-300 group-hover:gap-2.5">
                Explorer <ArrowRight className="h-4 w-4 transition-all" />
              </span>
            </div>
          </OrvWindow>
        </Link>

        <Link to="/tournaments" className="group block">
          <OrvWindow
            title="Module 05"
            subtitle="Arènes & Brackets"
            className="h-full transition duration-200 group-hover:-translate-y-0.5 group-hover:border-orv-cyan/70"
          >
            <div className="flex h-full flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 text-orv-cyan">
                  <Swords className="h-5 w-5" />
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white">
                    Tournois
                  </h2>
                </div>
                <p className="text-sm text-slate-300">
                  Retrouvez les arbres natifs interactifs et suivez le Tournoi Interclasse en direct
                  (épreuves, LCQ, draft & Top 16).
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-orv-cyan group-hover:gap-2.5">
                Suivre ({counts.tournamentsCount}) <ArrowRight className="h-4 w-4 transition-all" />
              </span>
            </div>
          </OrvWindow>
        </Link>

        <Link to="/character-sheet" className="group block">
          <OrvWindow
            title="Module 06"
            subtitle="Skill Sheet"
            className="h-full transition duration-200 group-hover:-translate-y-0.5 group-hover:border-violet-400/75"
          >
            <div className="flex h-full flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 text-violet-300">
                  <ScrollText className="h-5 w-5" />
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white">
                    Fiche de Personnage
                  </h2>
                </div>
                <p className="text-sm text-slate-300">
                  Consultez votre fiche de compétences privée au format livre plein écran, importée
                  et attribuée par le MJ.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-violet-300 group-hover:gap-2.5">
                Ouvrir ma fiche <ArrowRight className="h-4 w-4 transition-all" />
              </span>
            </div>
          </OrvWindow>
        </Link>

        <Link to="/portraits" className="group block md:col-span-2 lg:col-span-1">
          <OrvWindow
            title="Module 07"
            subtitle="Archives Visuelles"
            className="h-full transition duration-200 group-hover:-translate-y-0.5 group-hover:border-orv-cyan/70"
          >
            <div className="flex h-full flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 text-orv-cyan">
                  <Image className="h-5 w-5" />
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white">
                    Portraits
                  </h2>
                </div>
                <p className="text-sm text-slate-300">
                  Recherchez un personnage et inspectez son portrait en plein écran (anti-spoiler
                  pour les joueurs et registre complet pour le MJ).
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 font-display text-sm font-semibold text-orv-cyan group-hover:gap-2.5">
                Ouvrir la galerie <ArrowRight className="h-4 w-4 transition-all" />
              </span>
            </div>
          </OrvWindow>
        </Link>

        <Link to="/chroniques" className="group block md:col-span-2 lg:col-span-2">
          <OrvWindow
            title="Module 08"
            subtitle="Bibliothèque & Liseuse"
            className="h-full transition duration-200 group-hover:-translate-y-0.5 group-hover:border-orv-cyan/70"
          >
            <div className="flex h-full flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 text-orv-cyan">
                  <BookOpen className="h-5 w-5" />
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white">
                    Chroniques
                  </h2>
                </div>
                <p className="text-sm text-slate-300">
                  Lisez les récits et livres POV dans une liseuse littéraire dédiée (5 thèmes,
                  polices, lettrine, marque-pages locaux et reprise automatique de lecture).
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 font-display text-sm font-semibold text-orv-cyan group-hover:gap-2.5">
                Ouvrir la bibliothèque ({counts.chroniclesCount}{' '}
                {counts.chroniclesCount > 1 ? 'livres' : 'livre'})
                <ArrowRight className="h-4 w-4 transition-all" />
              </span>
            </div>
          </OrvWindow>
        </Link>
      </div>
    </div>
  );
}
