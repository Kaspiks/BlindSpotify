# frozen_string_literal: true

class Access
  # What the app can allow or refuse, from config/access.yml.
  module Registry
    Permission = Data.define(:code, :area, :name, :hint, :tiered, :in_group, :visitor, :needs) do
      alias_method :tiered?, :tiered
      alias_method :in_group?, :in_group
      alias_method :visitor?, :visitor

      def available?
        needs != "song_server" || SongServer::Client.configured?
      end
    end

    class << self
      def permissions
        @permissions ||= data["permissions"].flat_map do |area, entries|
          entries.map do |code, entry|
            Permission.new(code: code, area: area, name: entry["name"], hint: entry["hint"], tiered: entry.fetch("tier", true),
                           in_group: entry.fetch("in_group", false), visitor: entry.fetch("visitor", false), needs: entry["needs"])
          end
        end.index_by(&:code).freeze
      end

      def permission(code) = permissions[code.to_s]

      def by_area = permissions.values.group_by(&:area)

      def limits = data["limits"]

      def start = data["start"]

      private

      def data
        @data ||= YAML.safe_load_file(Rails.root.join("config/access.yml")).freeze
      end
    end
  end
end
