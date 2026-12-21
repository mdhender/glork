package feature_test

import (
	"fmt"
	"testing"
	"time"

	"app/database/factories"
	"app/tests"
)

func TestFirstProject(t *testing.T) {
	c := tests.New(t)
	c.Get("/").AssertOK().AssertInertia("Glork").
		AssertPropCount("projects", 0).AssertPropCount("archived", 0).AssertProp("project", nil)
	c.PostJSON("/projects", map[string]string{"title": "   "}).AssertInvalid("title")
	c.AssertDatabaseCount("projects", 0)
	type created struct {
		ID int64 `json:"id"`
	}
	p := c.PostJSON("/projects", map[string]string{"title": "Tide"}).AssertCreated().
		AssertJSONPath("target_words", nil).AssertJSONPath("archived", false).JSON[created]()
	c.Get("/").AssertProp("projects.0.id", p.ID)
	page := c.Get(fmt.Sprintf("/projects/%d", p.ID)).AssertProp("step", 0).
		AssertProp("project.title", "Tide").AssertPropCount("project.progress", 10)
	for i := range 10 {
		page.AssertProp(fmt.Sprintf("project.progress.%d", i), "Not started")
	}
}

func TestProjectCreationRetry(t *testing.T) {
	c := tests.New(t)
	data := map[string]string{"title": "Echo", "creation_id": "fbdf799e-7b82-43c1-988f-7106d8d79f19"}
	p := c.PostJSON("/projects", data).AssertCreated().JSON[struct {
		ID int64 `json:"id"`
	}]()
	c.PostJSON("/projects", data).AssertOK().AssertJSONPath("id", p.ID)
	c.AssertDatabaseCount("projects", 1)
	data["creation_id"] = "e8b96bb2-6272-48e7-9821-f86ed48dbf55"
	c.PostJSON("/projects", data).AssertCreated()
	c.AssertDatabaseCount("projects", 2)
}

func TestProjectWorkspace(t *testing.T) {
	c := tests.New(t)
	p := c.Create(factories.Project)
	other := c.Create(factories.Project)
	path := fmt.Sprintf("/projects/%d", p.ID)
	progress := p.Progress.V
	progress[0], progress[4], progress[9] = "Complete", "Skipped", "In progress"
	data := map[string]any{
		"title": "New title ", "genre": "Mystery", "author": "Lee", "notes": "First\nSecond\n",
		"target_words": 85001, "archived": false, "progress": progress, "version": 1,
	}
	c.Travel(time.Hour)
	c.PutJSON(path, data).AssertOK().AssertJSONPath("version", 2)
	c.Refresh(&p)
	if !p.UpdatedAt.After(p.CreatedAt) {
		t.Fatal("modification date did not advance")
	}
	c.Get(path+"/settings").AssertProp("step", -1).
		AssertProp("project.title", "New title ").AssertProp("project.genre", "Mystery").
		AssertProp("project.author", "Lee").AssertProp("project.notes", "First\nSecond\n").
		AssertProp("project.target_words", 85001)
	for i := range 10 {
		c.Get(fmt.Sprintf("%s/steps/%d", path, i+1)).AssertOK().AssertProp("step", i+1).
			AssertProp("project.id", p.ID).AssertProp("project.progress", progress)
	}
	for _, bad := range []string{"0", "11", "bad"} {
		c.Get(path + "/steps/" + bad).AssertNotFound()
	}
	c.Get(fmt.Sprintf("/projects/%d", other.ID)).AssertProp("project.progress.0", "Not started")
	data["target_words"] = nil
	c.PutJSON(path, data).AssertStatus(409)
	c.DeleteJSON(path, map[string]int{"version": 1}).AssertStatus(409)
	c.Get(path).AssertProp("project.target_words", 85001)
	data["version"] = 2
	c.PutJSON(path, data).AssertOK()
	c.Get(path).AssertProp("project.target_words", nil)
}

func TestInvalidProjectEdits(t *testing.T) {
	c := tests.New(t)
	p := c.Create(factories.Project)
	path := fmt.Sprintf("/projects/%d", p.ID)
	for _, value := range []any{-1, 1.5, "many"} {
		c.PutJSON(path, map[string]any{"title": "Changed", "progress": p.Progress.V, "version": 1, "archived": false, "target_words": value}).AssertInvalid("target_words")
	}
	c.PutJSON(path, map[string]any{"title": " ", "progress": p.Progress.V[:9], "version": 1, "archived": false}).AssertInvalid("title", "progress")
	p.Progress.V[3] = "Maybe"
	c.PutJSON(path, map[string]any{"title": "Changed", "progress": p.Progress.V, "version": 1, "archived": false}).AssertInvalid("progress.3")
	c.Get(path).AssertProp("project.title", p.Title).AssertProp("project.version", 1)
}

func TestArchiveRestoreAndDelete(t *testing.T) {
	c := tests.New(t)
	p := c.Create(factories.Project)
	path := fmt.Sprintf("/projects/%d", p.ID)
	data := map[string]any{"title": p.Title, "version": 1, "archived": true, "progress": p.Progress.V}
	c.PutJSON(path, data).AssertOK()
	c.Get("/").AssertPropCount("projects", 0).AssertProp("archived.0.id", p.ID)
	c.Get(path).AssertProp("project.archived", true)
	data["version"], data["archived"] = 2, false
	c.PutJSON(path, data).AssertOK()
	c.Get("/").AssertProp("projects.0.id", p.ID).AssertPropCount("archived", 0)
	c.DeleteJSON(path, map[string]int{"version": 3}).AssertNoContent()
	c.DeleteJSON(path, map[string]int{"version": 3}).AssertNotFound()
	c.PutJSON(path, data).AssertNotFound()
	c.Get(path).AssertNotFound()
	c.Get("/").AssertPropCount("projects", 0).AssertPropCount("archived", 0)
}
