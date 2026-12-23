package actions

import (
	"context"
	"net/http"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/models"
)

type CharacterChange struct {
	ID     string
	Create bool
	Delete bool
	Fields db.Values
}

func ValidCharacterID(id string) bool {
	u, err := uuid.Parse(id)
	return err == nil && u != uuid.Nil() && u.String() == id
}

func SaveProject(ctx context.Context, id, version int64, fields db.Values, changes []CharacterChange) (models.Project, error) {
	var p models.Project
	err := db.Transaction(ctx, func(ctx context.Context) error {
		fields["version"] = version + 1
		count, err := model.Query[models.Project]().WhereEq("id", id).WhereEq("version", version).Update(ctx, fields)
		if err != nil {
			return err
		}
		if count == 0 {
			return ProjectConflict(ctx, id)
		}
		for _, change := range changes {
			if err := change.apply(ctx, id); err != nil {
				return err
			}
		}
		p, err = model.Find[models.Project](ctx, id)
		if err != nil {
			return err
		}
		return p.LoadCharacters(ctx)
	})
	return p, err
}

func (change CharacterChange) apply(ctx context.Context, projectID int64) error {
	if change.Create {
		err := db.Table("character_ids").Insert(ctx, db.Values{"uuid": change.ID})
		if db.IsUniqueViolation(err) {
			return web.Errorf(http.StatusConflict, "Character ID already used.")
		}
		if err != nil {
			return err
		}
		change.Fields["project_id"], change.Fields["uuid"] = projectID, change.ID
		return db.Table("characters").Insert(ctx, change.Fields)
	}
	row := db.Table("characters").WhereEq("project_id", projectID).WhereEq("uuid", change.ID)
	var count int64
	var err error
	if change.Delete {
		count, err = row.Delete(ctx)
	} else {
		count, err = row.Update(ctx, change.Fields)
	}
	if err != nil {
		return err
	}
	if count == 0 {
		return web.Errorf(http.StatusConflict, "Character not in this project.")
	}
	return nil
}

func ProjectConflict(ctx context.Context, id int64) error {
	exists, err := model.Query[models.Project]().WhereEq("id", id).Exists(ctx)
	if err != nil {
		return err
	}
	if !exists {
		return &web.Error{Status: http.StatusNotFound}
	}
	return &web.Error{Status: http.StatusConflict}
}
