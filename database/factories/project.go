package factories

import (
	"go.laravel.com/factory"

	"app/models"
)

var Project = factory.New(func(fake *factory.Faker) models.Project {
	return models.NewProject(fake.Name())
})
