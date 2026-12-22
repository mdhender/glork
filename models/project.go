package models

import (
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"
)

type Project struct {
	model.Model
	ID               int64             `json:"id"`
	CreationID       *string           `json:"-"`
	Title            string            `json:"title"`
	Author           string            `json:"author"`
	Genre            string            `json:"genre"`
	TargetWords      *int64            `json:"target_words"`
	Notes            string            `json:"notes"`
	Premise          string            `json:"premise"`
	InitialSituation string            `json:"initial_situation"`
	FirstTurn        string            `json:"first_turn"`
	SecondTurn       string            `json:"second_turn"`
	ThirdTurn        string            `json:"third_turn"`
	Resolution       string            `json:"resolution"`
	Archived         bool              `json:"archived"`
	Progress         db.JSON[[]string] `json:"progress"`
	Version          int64             `json:"version"`
	CreatedAt        time.Time         `json:"created_at"`
	UpdatedAt        time.Time         `json:"updated_at"`
}

const StepCount = 10

func NewProject(title string) Project {
	progress := make([]string, StepCount)
	for i := range progress {
		progress[i] = "Not started"
	}
	return Project{Title: title, Progress: db.NewJSON(progress), Version: 1}
}
