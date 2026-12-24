package feature_test

import (
	"fmt"
	"strings"
	"testing"
	"time"
	"uuid"

	"go.laravel.com/db"

	"app/database/factories"
	"app/tests"
)

func TestCharacterWorksheets(t *testing.T) {
	c := tests.New(t)
	creation := db.Values{"title": "Tides", "creation_id": uuid.NewV4().String()}
	p := c.PostJSON("/projects", creation).AssertCreated().AssertJSONCount("characters", 0).JSON[struct {
		ID       int64    `json:"id"`
		Progress []string `json:"progress"`
	}]()
	path := fmt.Sprintf("/projects/%d", p.ID)
	first, second := "efbf799e-7b82-43c1-988f-7106d8d79f19", "12bf799e-7b82-43c1-988f-7106d8d79f19"
	worksheet := db.Values{
		"id": first, "create": true, "name": "雪 ", "role": "  Watcher ", "arc_summary": "A\nB\n",
		"motivation": "\tFreedom", "objective": "Escape ", "opposition": "🐦", "transformation": " ",
		"personal_synopsis": "雪 watches. \n",
	}
	p.Progress[2] = "Complete"
	data := db.Values{"title": "Tides", "version": 1, "progress": p.Progress, "archived": false, "premise": "雪 waits.",
		"notes": "Loose ends", "target_words": 70000,
		"character_changes": []db.Values{worksheet, {"id": second, "create": true, "name": "雪 "}}}
	c.PutJSON(path, data).AssertOK().AssertJSONPath("version", 2).AssertJSONCount("characters", 2).
		AssertJSONMissingPath("characters.0.create").AssertJSONPath("characters.1.id", second).AssertJSONPath("characters.1.role", "")
	c.PutJSON(path, data).AssertStatus(409)
	c.DeleteJSON(path, db.Values{"version": 1}).AssertStatus(409)
	c.PostJSON("/projects", creation).AssertOK().AssertJSONPath("characters.0.id", first).AssertJSONPath("version", 2)
	page := c.Get(path+"/steps/3").AssertPropCount("project.characters", 2)
	delete(worksheet, "create")
	for field, text := range worksheet {
		page.AssertProp("project.characters.0."+field, text)
	}
	delete(worksheet, "id")
	worksheet["uuid"], worksheet["project_id"] = first, p.ID
	c.AssertDatabaseHas("characters", worksheet)

	delete(data, "premise")
	delete(data, "notes")
	delete(data, "target_words")
	data["version"] = 2
	data["character_changes"] = []db.Values{{"id": first, "create": false, "name": "Seer", "role": ""}}
	c.PutJSON(path, data).AssertOK().AssertJSONPath("characters.0.role", "").AssertJSONPath("characters.0.name", "Seer").
		AssertJSONPath("notes", "Loose ends").AssertJSONPath("target_words", 70000).
		AssertJSONPath("characters.0.personal_synopsis", "雪 watches. \n").AssertJSONPath("characters.1.name", "雪 ")
	delete(data, "character_changes")
	data["archived"], data["premise"] = true, "Delayed"
	c.PutJSON(path, data).AssertStatus(409)
	delete(data, "premise")
	data["version"] = 3
	c.PutJSON(path, data).AssertOK().AssertJSONCount("characters", 2)
	c.Get(path+"/settings").AssertProp("project.characters.0.name", "Seer").AssertProp("project.archived", true)
	data["version"], data["archived"], data["character_changes"] = 4, false, []any{}
	c.PutJSON(path, data).AssertOK().AssertJSONPath("characters.1.id", second)
	data["character_changes"] = []db.Values{{"id": first, "create": false, "objective": "Delayed"}}
	c.PutJSON(path, data).AssertStatus(409)
	remove := path + "/characters/" + first
	c.DeleteJSON(remove, db.Values{"version": 4}).AssertStatus(409)
	c.Get(path).AssertProp("project.characters.0.objective", "Escape ")
	c.Travel(time.Hour)
	c.DeleteJSON(remove, db.Values{"version": 5}).AssertOK().AssertJSONPath("version", 6).
		AssertJSONCount("characters", 1).AssertJSONPath("characters.0.id", second).
		AssertJSONPath("progress.2", "Complete").AssertJSONPath("premise", "雪 waits.")
	c.AssertDatabaseMissing("characters", db.Values{"uuid": first})
	c.DeleteJSON(remove, db.Values{"version": 5}).AssertStatus(409)
	data["version"] = 6
	c.PutJSON(path, data).AssertStatus(409)
	create := db.Values{"id": first, "create": true, "name": "Seer"}
	data["character_changes"] = []db.Values{create}
	c.PutJSON(path, data).AssertStatus(409)
	create["id"] = uuid.NewV4().String()
	c.PutJSON(path, data).AssertOK().AssertJSONPath("characters.1.personal_synopsis", "").AssertJSONPath("characters.1.id", create["id"])
}

func TestCharacterIsolationAndRollback(t *testing.T) {
	c := tests.New(t)
	p, other := c.Create(factories.Project), c.Create(factories.Project)
	path, otherPath := fmt.Sprintf("/projects/%d", p.ID), fmt.Sprintf("/projects/%d", other.ID)
	one, two := uuid.NewV4().String(), uuid.NewV4().String()
	first := db.Values{"id": one, "create": true, "name": "Kai"}
	second := db.Values{"id": two, "create": true, "name": "Kai"}
	data := db.Values{"title": p.Title, "version": 1, "progress": p.Progress.V, "archived": false, "character_changes": []db.Values{first}}
	c.Travel(time.Hour)
	c.PutJSON(path, data).AssertOK()
	c.Refresh(&p)
	if !p.UpdatedAt.After(p.CreatedAt) {
		t.Fatal("character creation did not advance modification date")
	}
	c.DeleteJSON(otherPath+"/characters/"+one, db.Values{"version": 1}).AssertStatus(409)
	data["premise"] = "Not committed"
	for _, create := range []bool{true, false} {
		data["character_changes"] = []db.Values{second, {"id": one, "create": create, "name": "Wrong"}}
		c.PutJSON(otherPath, data).AssertStatus(409)
		c.AssertDatabaseMissing("character_ids", db.Values{"uuid": two})
		c.Get(otherPath).AssertProp("project.version", 1).AssertProp("project.premise", "").AssertPropCount("project.characters", 0)
		c.Get(path).AssertProp("project.characters.0.name", "Kai")
	}
	data["character_changes"] = []db.Values{second}
	c.PutJSON(otherPath, data).AssertOK()
	c.DeleteJSON(path, db.Values{"version": 2}).AssertNoContent()
	c.AssertDatabaseCount("characters", 1)
	c.AssertDatabaseHas("characters", db.Values{"uuid": two, "project_id": other.ID})
	data["version"], data["character_changes"] = 2, []db.Values{first}
	c.PutJSON(otherPath, data).AssertStatus(409)
	c.DeleteJSON(path+"/characters/"+one, db.Values{"version": 2}).AssertNotFound()
}

func TestMalformedCharacterChanges(t *testing.T) {
	c := tests.New(t)
	p := c.Create(factories.Project)
	path := fmt.Sprintf("/projects/%d", p.ID)
	id := "efbf799e-7b82-43c1-988f-7106d8d79f19"
	data := db.Values{"title": "Changed", "version": 1, "progress": p.Progress.V, "archived": false}
	valid := db.Values{"id": id, "create": true, "name": "Ke\u0301a"}
	for _, bad := range []any{nil, false, "bad", db.Values{}, []any{nil}, []db.Values{valid, valid}} {
		data["character_changes"] = bad
		c.PutJSON(path, data).AssertStatus(422)
	}
	for _, bad := range []db.Values{
		{"create": true, "name": "Kai"}, {"id": "bad", "create": true, "name": "Kai"},
		{"id": strings.ToUpper(id), "create": true, "name": "Kai"}, {"id": id, "name": "Kai"},
		{"id": id, "create": "true", "name": "Kai"}, {"id": id, "create": true},
		{"id": id, "create": false, "name": "\n\t "}, {"id": id, "create": true, "name": "　"},
		{"id": id, "create": true, "name": "\ufeff"}, {"id": id, "create": false, "name": "\u0085\ufeff "},
		{"id": id, "create": true, "name": "\u200b"}, {"id": id, "create": false, "name": " \u200d\u2060　"},
		{"id": id, "create": true, "name": "\ufe0f\u034f"},
		{"id": id, "create": true, "name": "\u2800"},
		{"id": id, "create": true, "name": "\ufffc"}, {"id": id, "create": true, "name": "\u3164"},
		{"id": id, "create": true, "name": "?!"}, {"id": id, "create": true, "name": "👩‍🚀"},
		{"id": id, "create": true, "name": "Kai", "role": nil}, {"id": id, "create": true, "name": "Kai", "arc_summary": 42},
		{"id": id, "create": true, "name": "Kai", "profile": "temporary"}, {"id": id, "create": true, "name": "Kai", "project_id": 3},
	} {
		data["character_changes"] = []db.Values{bad}
		c.PutJSON(path, data).AssertStatus(422)
	}
	c.DeleteJSON(path+"/characters/bad", db.Values{"version": 1}).AssertInvalid("id")
	c.DeleteJSON(path+"/characters/"+id, db.Values{}).AssertInvalid("version")
	c.Get(path).AssertProp("project.title", p.Title).AssertProp("project.version", 1).AssertPropCount("project.characters", 0)
	c.AssertDatabaseCount("character_ids", 0)

	data["character_changes"] = []db.Values{valid}
	c.PutJSON(path, data).AssertOK()
	data["version"], data["premise"] = 2, "Should roll back"
	for _, name := range []string{"\u200b", " \u2800\u200b", "\ufffc\ufffc", " \u200b\ufffc"} {
		data["character_changes"] = []db.Values{
			{"id": uuid.NewV4().String(), "create": true, "name": "Ana"},
			{"id": id, "create": false, "name": name},
		}
		c.PutJSON(path, data).AssertInvalid("character_changes.1.name")
	}
	c.Get(path).AssertProp("project.version", 2).AssertProp("project.premise", "").AssertProp("project.characters.0.name", "Kéa")
	c.AssertDatabaseCount("character_ids", 1)
}
