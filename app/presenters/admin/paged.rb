# frozen_string_literal: true

module Admin
  # Long lists, one page at a time. Include it and call `page_of` with the found records.
  module Paged
    PER_PAGE = 50

    attr_reader :page

    def more? = @more

    private

    def page_of(records, page)
      @page = [page.to_i, 1].max
      found = records.offset((@page - 1) * PER_PAGE).limit(PER_PAGE + 1).to_a
      @more = found.size > PER_PAGE
      found.first(PER_PAGE)
    end
  end
end
