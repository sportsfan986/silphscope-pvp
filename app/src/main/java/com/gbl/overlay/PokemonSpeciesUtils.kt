package com.gbl.overlay

/**
 * Shared Shadow, Mega/Primal, and base-species string helpers across OverlayService,
 * PokemonDatabase, TeamAndMetaEngine, Show6Engine, and CreatorCardsAnalyticsEngine.
 */
object PokemonSpeciesUtils {

    private val MEGA_PRIMAL_PAREN_REGEX = Regex("\\s*\\((?:Mega(?:\\s+[XY])?|Primal)\\)\\s*$", RegexOption.IGNORE_CASE)
    private val MEGA_PREFIX_XY_EXTRACT_REGEX = Regex("^Mega\\s+(.+?)\\s+([XY])$", RegexOption.IGNORE_CASE)
    private val MEGA_PRIMAL_PREFIX_REGEX = Regex("^(?:Mega|Primal)\\s+", RegexOption.IGNORE_CASE)
    private val CANON_PAREN_REGEX = Regex("^(.+?)\\s*\\((Primal|Mega(?:\\s+[XY])?)\\)$", RegexOption.IGNORE_CASE)
    private val CANON_MEGA_PREFIX_REGEX = Regex("^Mega\\s+(.+)$", RegexOption.IGNORE_CASE)
    private val CANON_MEGA_SUFFIX_XY_REGEX = Regex("^(.+?)\\s+Mega\\s+([XY])$", RegexOption.IGNORE_CASE)
    private val CANON_MEGA_SUFFIX_REGEX = Regex("^(.+?)\\s+Mega$", RegexOption.IGNORE_CASE)
    private val CANON_PRIMAL_PREFIX_REGEX = Regex("^Primal\\s+(.+)$", RegexOption.IGNORE_CASE)
    private val CANON_PRIMAL_SUFFIX_REGEX = Regex("^(.+?)\\s+Primal$", RegexOption.IGNORE_CASE)
    private val S_SHORT_PREFIX_REGEX = Regex("^S_", RegexOption.IGNORE_CASE)
    private val SHADOW_PREFIX_REGEX = Regex("^Shadow\\s+", RegexOption.IGNORE_CASE)
    private val SHADOW_PAREN_REGEX = Regex("\\s*\\(Shadow\\)\\s*$", RegexOption.IGNORE_CASE)
    private val SHADOW_SUFFIX_ID_REGEX = Regex("_shadow$", RegexOption.IGNORE_CASE)
    private val STANCE_SUFFIX_ID_REGEX = Regex("_(full_belly|hangry|disguised|busted|gulping|gorging|shield|blade)$", RegexOption.IGNORE_CASE)
    private val STANCE_SUFFIX_PAREN_REGEX = Regex("\\s*\\((full\\s*belly|hangry|disguised|busted|gulping|gorging|shield|blade)\\)\\s*$", RegexOption.IGNORE_CASE)

    fun isShadowSpeciesName(raw: String?): Boolean {
        val s = raw.orEmpty().trim()
        return S_SHORT_PREFIX_REGEX.containsMatchIn(s) ||
            s.startsWith("Shadow ", ignoreCase = true) ||
            s.contains("(Shadow)", ignoreCase = true) ||
            s.endsWith("_shadow", ignoreCase = true)
    }

    fun stripShadowPrefixAndTag(raw: String?): String {
        return raw.orEmpty().trim()
            .replace(S_SHORT_PREFIX_REGEX, "")
            .replace(SHADOW_PREFIX_REGEX, "")
            .replace(SHADOW_PAREN_REGEX, "")
            .replace(SHADOW_SUFFIX_ID_REGEX, "")
            .trim()
    }

    fun stripShadowAndBattleFormSuffix(idOrName: String?): String {
        return idOrName.orEmpty().trim().lowercase()
            .replace(SHADOW_PREFIX_REGEX, "")
            .replace(SHADOW_PAREN_REGEX, "")
            .replace(SHADOW_SUFFIX_ID_REGEX, "")
            .replace(STANCE_SUFFIX_ID_REGEX, "")
            .replace(STANCE_SUFFIX_PAREN_REGEX, "")
            .trim()
    }

    fun stripMegaOrPrimalToBaseName(rawName: String): String {
        var s = rawName.trim()
        if (s.isEmpty()) return ""
        s = s.replace(MEGA_PRIMAL_PAREN_REGEX, "").trim()
        s = s.replace(MEGA_PREFIX_XY_EXTRACT_REGEX, "$1").trim()
        s = s.replace(MEGA_PRIMAL_PREFIX_REGEX, "").trim()
        return s
    }

    fun canonicalizeMegaFormDisplayName(rawName: String): String {
        val s = rawName.trim()
        if (s.isEmpty()) return ""
        CANON_PAREN_REGEX.matchEntire(s)?.let { m ->
            val base = m.groupValues[1].trim()
            val formTok = m.groupValues[2].trim().lowercase()
            val canonForm = when {
                formTok == "primal" -> "Primal"
                formTok.endsWith("x") -> "Mega X"
                formTok.endsWith("y") -> "Mega Y"
                else -> "Mega"
            }
            return "$base ($canonForm)"
        }
        MEGA_PREFIX_XY_EXTRACT_REGEX.matchEntire(s)?.let { m ->
            return "${m.groupValues[1].trim()} (Mega ${m.groupValues[2].uppercase()})"
        }
        CANON_MEGA_PREFIX_REGEX.matchEntire(s)?.let { m ->
            return "${m.groupValues[1].trim()} (Mega)"
        }
        CANON_MEGA_SUFFIX_XY_REGEX.matchEntire(s)?.let { m ->
            return "${m.groupValues[1].trim()} (Mega ${m.groupValues[2].uppercase()})"
        }
        CANON_MEGA_SUFFIX_REGEX.matchEntire(s)?.let { m ->
            return "${m.groupValues[1].trim()} (Mega)"
        }
        CANON_PRIMAL_PREFIX_REGEX.matchEntire(s)?.let { m ->
            return "${m.groupValues[1].trim()} (Primal)"
        }
        CANON_PRIMAL_SUFFIX_REGEX.matchEntire(s)?.let { m ->
            return "${m.groupValues[1].trim()} (Primal)"
        }
        return s
    }

    fun isMegaOrPrimalSpecies(name: String, speciesId: String = ""): Boolean {
        val lower = name.trim().lowercase()
        val idLower = speciesId.trim().lowercase()
        return lower.contains("(mega") ||
            lower.startsWith("mega ") ||
            lower.contains(" mega") ||
            lower.contains("_mega") ||
            lower.contains("(primal") ||
            lower.startsWith("primal ") ||
            lower.contains(" primal") ||
            lower.contains("_primal") ||
            idLower.endsWith("_mega") ||
            idLower.contains("_mega_") ||
            idLower.endsWith("_primal")
    }
}
