package neodb

import (
	"strings"
	"time"

	neodbsdk "github.com/vincentchyu/neodb-go"
)

func convertShelfRecords(src []neodbsdk.ShelfRecord) []Record {
	if len(src) == 0 {
		return []Record{}
	}
	records := make([]Record, 0, len(src))
	for _, r := range src {
		var rating float64
		if r.Item.Rating != nil {
			rating = *r.Item.Rating
		}
		var comment string
		if r.CommentText != nil {
			comment = *r.CommentText
		}
		var grade int
		if r.RatingGrade != nil {
			grade = *r.RatingGrade
		}
		var created string
		if !r.CreatedTime.IsZero() {
			created = r.CreatedTime.UTC().Format(time.RFC3339)
		}

		records = append(records, Record{
			Item: Item{
				UUID:           r.Item.UUID,
				Title:          r.Item.Title,
				LocalizedTitle: r.Item.LocalizedTitle,
				Cover:          r.Item.CoverImageURL,
				Category:       r.Item.Category,
				Brief:          r.Item.Brief,
				URL:            r.Item.URL,
				Rating:         rating,
			},
			CreatedTime: created,
			CommentText: comment,
			RatingGrade: grade,
			ShelfType:   r.ShelfType,
			Visibility:  r.Visibility,
			PostID:      r.PostID,
		})
	}
	return normalizeRecords(records)
}

func normalizeRecords(records []Record) []Record {
	if records == nil {
		return []Record{}
	}
	for i := range records {
		records[i].Item.URL = normalizeURL(records[i].Item.URL)
		records[i].Item.Title = neodbsdk.PickLocalizedText(
			records[i].Item.Title,
			records[i].Item.LocalizedTitle,
		)
		records[i].Item.LocalizedTitle = nil
	}
	return records
}

func normalizeURL(url string) string {
	if url == "" {
		return ""
	}
	if strings.HasPrefix(url, "http://") || strings.HasPrefix(url, "https://") {
		return url
	}
	if url[0] == '/' {
		return url
	}
	return "/" + url
}
