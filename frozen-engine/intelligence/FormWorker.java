// SPDX-License-Identifier: AGPL-3.0-only
import com.google.gson.Gson;
import org.languagetool.JLanguageTool;
import org.languagetool.Languages;
import org.languagetool.rules.RuleMatch;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.*;

class FormWorker {
    public static void main(String[] args) throws Exception {
        var json = new Gson();
        var engine = new JLanguageTool(Languages.getLanguageForShortCode("en-US"));
        var enabled = Set.of(args);
        for (var rule : engine.getAllRules()) {
            if (enabled.contains(rule.getId())) engine.enableRule(rule.getId());
            else engine.disableRule(rule.getId());
        }
        var reader = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        String line;
        while ((line = reader.readLine()) != null) {
            try {
                String text = json.fromJson(line, String.class);
                var matched = new ArrayList<Object>();
                for (RuleMatch match : engine.check(text)) {
                    String rule = match.getRule().getId();
                    if (!enabled.contains(rule)) continue;
                    var replacements = match.getSuggestedReplacements().stream().map(s -> Map.of("value", s)).toList();
                    matched.add(Map.of("offset", match.getFromPos(), "length", match.getToPos()-match.getFromPos(),
                        "message", match.getMessage(), "rule", Map.of("id",rule), "replacements",replacements));
                }
                System.out.println(json.toJson(Map.of("matches",matched,"software",Map.of("version",JLanguageTool.VERSION))));
            } catch (Exception e) {
                System.out.println("{\"error\":true}");
            }
        }
    }
}
